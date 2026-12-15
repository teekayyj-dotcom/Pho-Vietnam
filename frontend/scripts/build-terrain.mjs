#!/usr/bin/env node
// Build the terrain heightmaps (HeightmapMeta, see src/features/terrain/contract.ts). Run manually; the outputs in
// src/assets/geo/ are committed:
//   vn-height.png    + .json   full grid, 0.0125°/px (quality tier 'high')
//   vn-height-sm.png + .json   half grid, 0.025°/px, 2×2 mean of the full grid (quality tier 'low', phones)
// Both are trimmed: pixels farther than TRIM_DEG from any Vietnamese province polygon are stored as 0 m. Nothing
// outside the country is ever drawn (the land mask comes from the TopoJSON), and flat zeros compress to almost nothing.
//
//   npm run terrain                    # download (if missing) + build + verify
//   FORCE_DOWNLOAD=1 npm run terrain
//   FROM_PNG=1 npm run terrain         # re-derive trim + small grid from the committed vn-height.png (no tiles)
//
// Source: AWS Terrain Tiles (Mapzen / Tilezen "terrarium" PNG, open data, no key), zoom TILE_Z.
// The DEM supplies HEIGHTS ONLY. Coastline, land mask and borders (Hoàng Sa and Trường Sa included)
// come from vn-34.topo.json / archipelagos.topo.json; never take boundary data from this source.
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PNG } from 'pngjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const RAW = resolve(ROOT, 'data/geo/raw/terrarium')
const OUT_PNG = resolve(ROOT, 'src/assets/geo/vn-height.png')
const OUT_JSON = resolve(ROOT, 'src/assets/geo/vn-height.json')
const OUT_SM_PNG = resolve(ROOT, 'src/assets/geo/vn-height-sm.png')
const OUT_SM_JSON = resolve(ROOT, 'src/assets/geo/vn-height-sm.json')
const PROVINCES = resolve(ROOT, 'src/assets/geo/vn-34.topo.json')
/** Keep real heights this far (degrees, ≈ 16 km) around the country; the mesh smooths over ±5 px only. */
const TRIM_DEG = 0.15

const TILE_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
/** z8 ≈ 0.0055°/px at the equator, finer than the 0.0125°/px output grid. */
const TILE_Z = 8
const TILE_SIZE = 256
const CONCURRENCY = 8
const RETRIES = 4

// Must match HEIGHTMAP_BBOX / HEIGHTMAP_DEG_PER_PX in src/features/terrain/contract.ts.
const BBOX = { west: 102.0, east: 118.5, south: 5.5, north: 23.6 }
const DEG = 0.0125
const WIDTH = Math.round((BBOX.east - BBOX.west) / DEG) // 1320
const HEIGHT = Math.round((BBOX.north - BBOX.south) / DEG) // 1448

const fail = (msg) => {
  console.error(`✗ TERRAIN CHECK FAILED: ${msg}`)
  process.exit(1)
}

// ── Web-Mercator: lon/lat → global pixel coordinates at TILE_Z (pixel centres at integer + 0.5) ──
const WORLD_PX = TILE_SIZE * 2 ** TILE_Z
const lonToPx = (lon) => ((lon + 180) / 360) * WORLD_PX
const latToPx = (lat) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * WORLD_PX

// Sample positions (in "pixel-centre" space, i.e. px - 0.5) and the tiles bilinear needs around them.
const sx0 = lonToPx(BBOX.west + 0.5 * DEG) - 0.5
const sx1 = lonToPx(BBOX.east - 0.5 * DEG) - 0.5
const sy0 = latToPx(BBOX.north - 0.5 * DEG) - 0.5
const sy1 = latToPx(BBOX.south + 0.5 * DEG) - 0.5
const tx0 = Math.floor(Math.floor(sx0) / TILE_SIZE)
const tx1 = Math.floor((Math.floor(sx1) + 1) / TILE_SIZE)
const ty0 = Math.floor(Math.floor(sy0) / TILE_SIZE)
const ty1 = Math.floor((Math.floor(sy1) + 1) / TILE_SIZE)

// ── Download (cached) ──
const tilePath = (x, y) => resolve(RAW, String(TILE_Z), String(x), `${y}.png`)

async function exists(p) {
  try {
    return (await stat(p)).size > 0
  } catch {
    return false
  }
}

async function fetchTile(x, y) {
  const path = tilePath(x, y)
  if (!process.env.FORCE_DOWNLOAD && (await exists(path))) return 'cached'
  const url = TILE_URL.replace('{z}', TILE_Z).replace('{x}', x).replace('{y}', y)
  let lastErr
  for (let attempt = 1; attempt <= RETRIES; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const buf = Buffer.from(await res.arrayBuffer())
      PNG.sync.read(buf) // reject truncated / non-PNG bodies before caching
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, buf)
      return 'downloaded'
    } catch (err) {
      lastErr = err
      await new Promise((r) => setTimeout(r, 500 * 2 ** (attempt - 1)))
    }
  }
  throw new Error(`${url}: ${lastErr?.message ?? lastErr}`)
}

/** Download (cached) + mosaic + bilinear resample of the terrarium tiles → whole metres, sea clamped to 0. */
async function fromTiles() {
  const jobs = []
  for (let x = tx0; x <= tx1; x++) for (let y = ty0; y <= ty1; y++) jobs.push([x, y])
  console.log(`→ terrarium z${TILE_Z}: tiles x ${tx0}–${tx1}, y ${ty0}–${ty1} (${jobs.length} tiles)`)

  const counts = { cached: 0, downloaded: 0 }
  {
    let next = 0
    const worker = async () => {
      while (next < jobs.length) {
        const [x, y] = jobs[next++]
        counts[await fetchTile(x, y)]++
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  }
  console.log(`  ${counts.downloaded} downloaded, ${counts.cached} cached`)

  // ── Mosaic of decoded metres ──
  const MW = (tx1 - tx0 + 1) * TILE_SIZE
  const MH = (ty1 - ty0 + 1) * TILE_SIZE
  const mosaic = new Float32Array(MW * MH)
  for (const [x, y] of jobs) {
    const png = PNG.sync.read(await readFile(tilePath(x, y)))
    if (png.width !== TILE_SIZE || png.height !== TILE_SIZE) fail(`tile ${x}/${y} is ${png.width}×${png.height}`)
    const ox = (x - tx0) * TILE_SIZE
    const oy = (y - ty0) * TILE_SIZE
    const d = png.data // RGBA
    for (let r = 0; r < TILE_SIZE; r++) {
      const row = (oy + r) * MW + ox
      for (let c = 0; c < TILE_SIZE; c++) {
        const i = (r * TILE_SIZE + c) * 4
        mosaic[row + c] = d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768
      }
    }
  }

  // ── Resample (bilinear) to the plain lon/lat grid, clamp sea to 0, encode rg16 ──
  const baseX = tx0 * TILE_SIZE
  const baseY = ty0 * TILE_SIZE
  const metres = new Int16Array(WIDTH * HEIGHT)
  const colX = new Float64Array(WIDTH)
  for (let col = 0; col < WIDTH; col++) colX[col] = lonToPx(BBOX.west + (col + 0.5) * DEG) - 0.5 - baseX
  for (let row = 0; row < HEIGHT; row++) {
    const fy = latToPx(BBOX.north - (row + 0.5) * DEG) - 0.5 - baseY
    const y0 = Math.floor(fy)
    const wy = fy - y0
    const r0 = y0 * MW
    const r1 = r0 + MW
    for (let col = 0; col < WIDTH; col++) {
      const fx = colX[col]
      const x0 = Math.floor(fx)
      const wx = fx - x0
      const top = mosaic[r0 + x0] * (1 - wx) + mosaic[r0 + x0 + 1] * wx
      const bot = mosaic[r1 + x0] * (1 - wx) + mosaic[r1 + x0 + 1] * wx
      metres[row * WIDTH + col] = Math.max(0, Math.round(top * (1 - wy) + bot * wy))
    }
  }
  return metres
}

/**
 * FROM_PNG=1: start from the committed vn-height.png instead of the tiles (same grid; re-trimming is idempotent).
 * Useful when the tile cache is slow or missing; the tile path stays the reference build.
 */
async function fromPng() {
  console.log(`→ FROM_PNG: reading ${OUT_PNG.slice(ROOT.length + 1)}`)
  const png = PNG.sync.read(await readFile(OUT_PNG))
  if (png.width !== WIDTH || png.height !== HEIGHT) fail(`input ${png.width}×${png.height}, expected ${WIDTH}×${HEIGHT}`)
  const metres = new Int16Array(WIDTH * HEIGHT)
  for (let i = 0; i < metres.length; i++) metres[i] = png.data[i * 4] * 256 + png.data[i * 4 + 1] - 32768
  return metres
}

const metres = process.env.FROM_PNG === '1' ? await fromPng() : await fromTiles()
let maxElevation = 0
let maxAt = 0
for (let i = 0; i < metres.length; i++) {
  if (metres[i] > maxElevation) {
    maxElevation = metres[i]
    maxAt = i
  }
}

// ── Trim: zero everything farther than TRIM_DEG from Vietnam (provinces incl. Hoàng Sa / Trường Sa) ──
const require = createRequire(import.meta.url)
const { feature } = require('topojson-client')
const topo = JSON.parse(await readFile(PROVINCES, 'utf8'))
const keep = new Uint8Array(WIDTH * HEIGHT)
{
  // Scanline fill (even-odd per province) at pixel centres.
  const xsByRow = Array.from({ length: HEIGHT }, () => [])
  for (const f of feature(topo, topo.objects.provinces).features) {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
    for (const poly of polys) {
      for (const ring of poly) {
        for (let k = 1; k < ring.length; k++) {
          const x0 = (ring[k - 1][0] - BBOX.west) / DEG
          const y0 = (BBOX.north - ring[k - 1][1]) / DEG
          const x1 = (ring[k][0] - BBOX.west) / DEG
          const y1 = (BBOX.north - ring[k][1]) / DEG
          if (y0 === y1) continue
          const ra = Math.max(0, Math.ceil(Math.min(y0, y1) - 0.5))
          const rb = Math.min(HEIGHT - 1, Math.ceil(Math.max(y0, y1) - 0.5) - 1)
          for (let r = ra; r <= rb; r++) xsByRow[r].push(x0 + ((r + 0.5 - y0) / (y1 - y0)) * (x1 - x0))
          // Tiny islets narrower than a pixel: mark the vertex pixel itself.
          const c = Math.floor(x0)
          const r = Math.floor(y0)
          if (c >= 0 && r >= 0 && c < WIDTH && r < HEIGHT) keep[r * WIDTH + c] = 1
        }
      }
    }
    for (let r = 0; r < HEIGHT; r++) {
      const xs = xsByRow[r]
      if (xs.length < 2) {
        xs.length = 0
        continue
      }
      xs.sort((a, b) => a - b)
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.max(0, Math.ceil(xs[k] - 0.5))
        const b = Math.min(WIDTH - 1, Math.ceil(xs[k + 1] - 0.5) - 1)
        if (b >= a) keep.fill(1, r * WIDTH + a, r * WIDTH + b + 1)
      }
      xs.length = 0
    }
  }
  // Square dilation by TRIM_DEG (two 1-D passes of a running "any").
  const R = Math.ceil(TRIM_DEG / DEG)
  const tmp = new Uint8Array(WIDTH * HEIGHT)
  for (let r = 0; r < HEIGHT; r++) {
    let last = -Infinity
    for (let c = 0; c < WIDTH; c++) if (keep[r * WIDTH + c]) last = c; else if (c - last <= R) tmp[r * WIDTH + c] = 1
    last = Infinity
    for (let c = WIDTH - 1; c >= 0; c--) {
      if (keep[r * WIDTH + c]) {
        last = c
        tmp[r * WIDTH + c] = 1
      } else if (last - c <= R) tmp[r * WIDTH + c] = 1
    }
  }
  keep.fill(0)
  for (let c = 0; c < WIDTH; c++) {
    let last = -Infinity
    for (let r = 0; r < HEIGHT; r++) if (tmp[r * WIDTH + c]) last = r; else if (r - last <= R) keep[r * WIDTH + c] = 1
    last = Infinity
    for (let r = HEIGHT - 1; r >= 0; r--) {
      if (tmp[r * WIDTH + c]) {
        last = r
        keep[r * WIDTH + c] = 1
      } else if (last - r <= R) keep[r * WIDTH + c] = 1
    }
  }
}
let kept = 0
let trimmedMax = 0
let trimmedMaxAt = 0
for (let i = 0; i < metres.length; i++) {
  if (!keep[i]) metres[i] = 0
  else kept++
  if (metres[i] > trimmedMax) {
    trimmedMax = metres[i]
    trimmedMaxAt = i
  }
}
console.log(`→ trimmed to Vietnam ± ${TRIM_DEG}°: ${((kept / metres.length) * 100).toFixed(1)} % of pixels kept`)

// ── Half-resolution grid for the 'low' tier: 2×2 mean ──
const SM_DEG = DEG * 2
const SM_W = WIDTH / 2
const SM_H = HEIGHT / 2
const metresSm = new Int16Array(SM_W * SM_H)
let maxSm = 0
for (let r = 0; r < SM_H; r++) {
  for (let c = 0; c < SM_W; c++) {
    const i = r * 2 * WIDTH + c * 2
    const m = Math.round((metres[i] + metres[i + 1] + metres[i + WIDTH] + metres[i + WIDTH + 1]) / 4)
    metresSm[r * SM_W + c] = m
    if (m > maxSm) maxSm = m
  }
}

/** rg16 RGB PNG (colour type 2), no gAMA / iCCP / sRGB chunk; browsers give A = 255. Smallest deflate strategy wins. */
function encode(values, width, height) {
  const rgb = Buffer.alloc(width * height * 3) // B stays 0
  for (let i = 0; i < values.length; i++) {
    const v = values[i] + 32768
    rgb[i * 3] = v >> 8
    rgb[i * 3 + 1] = v & 255
  }
  let best
  for (const deflateStrategy of [3 /* Z_RLE */, 0 /* default */, 1 /* filtered */]) {
    const buf = PNG.sync.write(
      { width, height, data: rgb },
      { colorType: 2, inputColorType: 2, inputHasAlpha: false, bitDepth: 8, deflateLevel: 9, deflateStrategy },
    )
    if (!best || buf.length < best.length) best = buf
  }
  return best
}
const pngBuf = encode(metres, WIDTH, HEIGHT)
const pngSmBuf = encode(metresSm, SM_W, SM_H)

/** @type {import('../src/features/terrain/contract').HeightmapMeta} */
const meta = {
  west: BBOX.west,
  east: BBOX.east,
  south: BBOX.south,
  north: BBOX.north,
  width: WIDTH,
  height: HEIGHT,
  degPerPx: DEG,
  encoding: 'rg16',
  maxElevation: trimmedMax,
  source: `AWS Terrain Tiles (Mapzen terrarium z${TILE_Z}; SRTM, GMTED, ETOPO1 and others), bilinear to ${DEG}°/px, sea clamped to 0 m, zero beyond ${TRIM_DEG}° of Vietnam`,
}
/** @type {import('../src/features/terrain/contract').HeightmapMeta} */
const metaSm = {
  ...meta,
  width: SM_W,
  height: SM_H,
  degPerPx: SM_DEG,
  maxElevation: maxSm,
  source: `${meta.source}; 2×2 mean to ${SM_DEG}°/px`,
}

// ── Verify (decode the PNG we are about to write, not the in-memory array) ──
console.log('→ verifying')
const check = PNG.sync.read(pngBuf)
if (check.width !== 1320 || check.height !== 1448) fail(`dimensions ${check.width}×${check.height}, expected 1320×1448`)
for (const t of ['gAMA', 'iCCP', 'sRGB']) if (pngBuf.includes(Buffer.from(t, 'latin1'))) fail(`PNG contains a ${t} chunk`)

const heightAt = (lon, lat) => {
  const col = Math.floor((lon - BBOX.west) / DEG)
  const row = Math.floor((BBOX.north - lat) / DEG)
  const i = (row * WIDTH + col) * 4
  if (check.data[i + 2] !== 0 || check.data[i + 3] !== 255) fail(`pixel ${col},${row}: B/A not 0/255`)
  return check.data[i] * 256 + check.data[i + 1] - 32768
}
const fansipan = heightAt(103.775, 22.303)
const haNoi = heightAt(105.854, 21.028)
const sea = heightAt(112, 14)
console.log(`  Fansipan (103.775, 22.303): ${fansipan} m`)
console.log(`  Hà Nội   (105.854, 21.028): ${haNoi} m`)
console.log(`  open sea (112, 14):         ${sea} m`)
// The bbox's south-east corner reaches northern Borneo, so the file's maximum is Mount Kinabalu (4095 m,
// 116.56°E 6.08°N), not Fansipan. Check both: the overall max, and the max north of 8°N (Hoàng Liên Sơn).
const maxLon = BBOX.west + ((maxAt % WIDTH) + 0.5) * DEG
const maxLat = BBOX.north - (Math.floor(maxAt / WIDTH) + 0.5) * DEG
let northMax = 0
let northAt = 0
for (let i = 0; i < Math.floor((BBOX.north - 8) / DEG) * WIDTH; i++) {
  if (metres[i] > northMax) {
    northMax = metres[i]
    northAt = i
  }
}
const northLon = BBOX.west + ((northAt % WIDTH) + 0.5) * DEG
const northLat = BBOX.north - (Math.floor(northAt / WIDTH) + 0.5) * DEG
console.log(`  untrimmed max:              ${maxElevation} m at ${maxLon.toFixed(3)}, ${maxLat.toFixed(3)}`)
console.log(`  max north of 8°N:           ${northMax} m at ${northLon.toFixed(3)}, ${northLat.toFixed(3)}`)
if (!(fansipan > 2500)) fail(`Fansipan ${fansipan} m, expected > 2500`)
if (!(haNoi < 100)) fail(`Hà Nội ${haNoi} m, expected < 100`)
if (sea !== 0) fail(`open sea ${sea} m, expected 0`)
const inputTrimmed = process.env.FROM_PNG === '1' && maxElevation < 3500
if (inputTrimmed) console.log('  (input already trimmed: Kinabalu check skipped)')
else if (!(maxElevation >= 3500 && maxElevation <= 4100) || Math.abs(maxLon - 116.56) > 0.15 || Math.abs(maxLat - 6.08) > 0.15) {
  fail(`maxElevation ${maxElevation} m at ${maxLon}, ${maxLat}, expected Kinabalu 3500–4100 m`)
}
if (!(northMax >= 2800 && northMax <= 3300)) fail(`max north of 8°N ${northMax} m, expected 2800–3300`)
// After the trim the maximum must be in Vietnam (Hoàng Liên Sơn), Kinabalu and Laos gone.
const tLon = BBOX.west + ((trimmedMaxAt % WIDTH) + 0.5) * DEG
const tLat = BBOX.north - (Math.floor(trimmedMaxAt / WIDTH) + 0.5) * DEG
console.log(`  trimmed max:                ${trimmedMax} m at ${tLon.toFixed(3)}, ${tLat.toFixed(3)}`)
if (!(trimmedMax >= 2500 && trimmedMax <= 3300) || tLat < 21 || tLon > 105) fail(`trimmed max ${trimmedMax} m at ${tLon}, ${tLat}`)
if (heightAt(116.56, 6.08) !== 0) fail('Kinabalu survived the trim')
// Small grid: decode it and check the same landmarks.
const checkSm = PNG.sync.read(pngSmBuf)
if (checkSm.width !== SM_W || checkSm.height !== SM_H) fail(`small dimensions ${checkSm.width}×${checkSm.height}`)
for (const t of ['gAMA', 'iCCP', 'sRGB']) if (pngSmBuf.includes(Buffer.from(t, 'latin1'))) fail(`small PNG contains a ${t} chunk`)
const heightSm = (lon, lat) => {
  const i = (Math.floor((BBOX.north - lat) / SM_DEG) * SM_W + Math.floor((lon - BBOX.west) / SM_DEG)) * 4
  return checkSm.data[i] * 256 + checkSm.data[i + 1] - 32768
}
console.log(`  small: Fansipan ${heightSm(103.775, 22.303)} m, Hà Nội ${heightSm(105.854, 21.028)} m, max ${maxSm} m`)
if (!(heightSm(103.775, 22.303) > 2200) || !(heightSm(105.854, 21.028) < 100)) fail('small grid landmarks off')

await writeFile(OUT_PNG, pngBuf)
await writeFile(OUT_JSON, `${JSON.stringify(meta, null, 2)}\n`)
await writeFile(OUT_SM_PNG, pngSmBuf)
await writeFile(OUT_SM_JSON, `${JSON.stringify(metaSm, null, 2)}\n`)
for (const p of [OUT_PNG, OUT_JSON, OUT_SM_PNG, OUT_SM_JSON]) {
  console.log(`  ${p.slice(ROOT.length + 1)}: ${((await stat(p)).size / 1024).toFixed(1)} KB`)
}
console.log('✓ terrain build OK')

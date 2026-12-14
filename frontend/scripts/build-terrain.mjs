#!/usr/bin/env node
// Build the /dev/terrain heightmap: src/assets/geo/vn-height.png + vn-height.json (HeightmapMeta,
// see src/features/terrain/contract.ts). Run manually; the outputs in src/assets/geo/ are committed.
//
//   npm run terrain                    # download (if missing) + build + verify
//   FORCE_DOWNLOAD=1 npm run terrain
//
// Source: AWS Terrain Tiles (Mapzen / Tilezen "terrarium" PNG, open data, no key), zoom TILE_Z.
// The DEM supplies HEIGHTS ONLY. Coastline, land mask and borders (Hoàng Sa and Trường Sa included)
// come from vn-34.topo.json / archipelagos.topo.json; never take boundary data from this source.
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PNG } from 'pngjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const RAW = resolve(ROOT, 'data/geo/raw/terrarium')
const OUT_PNG = resolve(ROOT, 'src/assets/geo/vn-height.png')
const OUT_JSON = resolve(ROOT, 'src/assets/geo/vn-height.json')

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

let maxElevation = 0
let maxAt = 0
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
    const m = Math.max(0, Math.round(top * (1 - wy) + bot * wy))
    metres[row * WIDTH + col] = m
    if (m > maxElevation) {
      maxElevation = m
      maxAt = row * WIDTH + col
    }
  }
}

const rgb = Buffer.alloc(WIDTH * HEIGHT * 3) // B stays 0
for (let i = 0; i < metres.length; i++) {
  const v = metres[i] + 32768
  rgb[i * 3] = v >> 8
  rgb[i * 3 + 1] = v & 255
}

// RGB (colour type 2), no gAMA / iCCP / sRGB chunk (pngjs only writes gAMA when `gamma` is set).
// Browsers decode RGB to RGBA with A = 255, as the contract expects. Keep the smallest deflate strategy.
let pngBuf
for (const deflateStrategy of [3 /* Z_RLE */, 0 /* default */, 1 /* filtered */]) {
  const buf = PNG.sync.write(
    { width: WIDTH, height: HEIGHT, data: rgb },
    { colorType: 2, inputColorType: 2, inputHasAlpha: false, bitDepth: 8, deflateLevel: 9, deflateStrategy },
  )
  if (!pngBuf || buf.length < pngBuf.length) pngBuf = buf
}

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
  maxElevation,
  source: `AWS Terrain Tiles (Mapzen terrarium z${TILE_Z}; SRTM, GMTED, ETOPO1 and others), bilinear to ${DEG}°/px, sea clamped to 0 m`,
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
console.log(`  maxElevation:               ${maxElevation} m at ${maxLon.toFixed(3)}, ${maxLat.toFixed(3)}`)
console.log(`  max north of 8°N:           ${northMax} m at ${northLon.toFixed(3)}, ${northLat.toFixed(3)}`)
if (!(fansipan > 2500)) fail(`Fansipan ${fansipan} m, expected > 2500`)
if (!(haNoi < 100)) fail(`Hà Nội ${haNoi} m, expected < 100`)
if (sea !== 0) fail(`open sea ${sea} m, expected 0`)
if (!(maxElevation >= 3500 && maxElevation <= 4100) || Math.abs(maxLon - 116.56) > 0.15 || Math.abs(maxLat - 6.08) > 0.15) {
  fail(`maxElevation ${maxElevation} m at ${maxLon}, ${maxLat}, expected Kinabalu 3500–4100 m`)
}
if (!(northMax >= 2800 && northMax <= 3300)) fail(`max north of 8°N ${northMax} m, expected 2800–3300`)

await writeFile(OUT_PNG, pngBuf)
await writeFile(OUT_JSON, `${JSON.stringify(meta, null, 2)}\n`)
for (const p of [OUT_PNG, OUT_JSON]) {
  console.log(`  ${p.slice(ROOT.length + 1)}: ${((await stat(p)).size / 1024).toFixed(1)} KB`)
}
console.log('✓ terrain build OK')

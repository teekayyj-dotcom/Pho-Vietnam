/**
 * The land, painted as ink and watercolour on silk ("mực loang trên lụa"): one indexed grid over the mainland
 * (incl. near-shore islands), coloured by a soft hypsometric wash (deep teal lowlands → muted teal-wash hills →
 * sand / sand-gold highlands) whose transitions are bent by low-frequency noise like pigment bleeding into wet
 * silk, with a faint darker "pooling" where one wash thins into the next, very soft hill-shading, a pale wash
 * along the inside of the coast, and sparse, thin, hand-inked contour lines (weight and opacity wander along
 * each line).
 *
 * Cheap by design (phones): the wash colour, shading and noise are computed per vertex (in JS or the vertex
 * shader); the fragment shader does two texture reads (land mask, coast distance), the contour maths, and four
 * texel fetches for the province wash only while a province is lit. No per-pixel noise, no loops.
 * Heights live in position.y; the vertex shader scales them by `uExag`, so exaggeration changes cost one uniform.
 * The sea is cut away by a land mask rasterised from loadGeo().country (the DEM only supplies heights), and
 * triangles that lie entirely at sea are never emitted (unused vertices are dropped too).
 *
 * Province highlight: an RG8 raster in the same lon/lat space as the land mask: R = province index + 1, G = the
 * texel's distance to its province border, normalised by the province's deepest interior point (0 = border,
 * 1 = heart). One weight per province (uniform array, animated by the scene). As the weight goes 0 → 1 a
 * sand-gold wash soaks outward from the heart of the province to its border, with a wide feathered, noise-bent
 * front, like ink spreading through silk; at weight 1 the whole province is washed and the edge stays feathered.
 *
 * Quality tiers: 'high' = grid at 0.0125° (full heightmap); 'low' = grid at 0.025° (≈ ¼ the vertices; the small
 * heightmap from loadHeightfield('low') is used 1:1, a full one is sampled every 2nd pixel), coarser rasters,
 * one texel fetch for the province wash.
 */
import { geoPath, geoTransform } from 'd3-geo'
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson'
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  LinearFilter,
  Mesh,
  NearestFilter,
  RedFormat,
  RGFormat,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
} from 'three'

import type { ProvinceFeature } from '@/features/map/geo'

import { KM_PER_DEG_LAT, KM_PER_DEG_LON, lonLatToWorld, type TerrainParams } from './contract'
import type { Heightfield } from './heightmap'
import type { QualityTier } from './quality'

/** Mainland extent (degrees); the offshore archipelagos are drawn as lines and points instead. */
export const MAINLAND = { west: 102.1, east: 109.6, south: 8.4, north: 23.5 } as const

/** Grid spacing per tier, degrees. */
const GRID_DEG: Record<QualityTier, number> = { high: 0.0125, low: 0.025 }

/** DEM smoothing for the mesh and contours, degrees (1.6 px of the full grid): clean, flowing contour lines. */
const SMOOTH_SIGMA_DEG = 0.02

/** Land-mask texels per grid cell (each axis). */
const MASK_SCALE = 3

/** Province-ID / coast-distance texels per grid cell (each axis): one per 0.0125° in both tiers. */
const ID_SCALE: Record<QualityTier, number> = { high: 1, low: 2 }

/** Coast distance encoding: byte = km * COAST_STEPS_PER_KM (so ≤ 12.75 km). */
const COAST_STEPS_PER_KM = 20

/** Highlight slots: index 0 = no province, 1..MAX_PROVINCES = province index + 1. */
export const MAX_PROVINCES = 40

/**
 * Watercolour palette (brand tokens, src/index.css), sRGB hex. The washes are deliberately muted: pigment on a
 * dark silk ground, not a printed atlas.
 */
export const INK_PALETTE = {
  /** Lowlands / deltas: teal-deep lifted a touch toward teal, just off the sea. */
  low: '#0f5b64',
  /** Mid hills (~600–1200 m): a greyed teal-wash. */
  mid: '#3a737a',
  /** Highlands (~1200–2000 m): muted sand. */
  high: '#a89270',
  /** Peaks (2000 m+): sand-gold, softened. */
  peak: '#c79d5e',
  /** Contour ink on dark washes (cream) and on the sand washes (sepia, from gold-deep). */
  lineLight: '#fbf5ea',
  lineDark: '#6e5420',
  /** Pale wash pooled just inside the coast (teal-wash). */
  coastWash: '#cfe5e2',
  /** Province highlight wash (sand-gold). */
  wash: '#d5a559',
} as const

/* ------------------------------------------------------------------ noise (JS, per vertex) */

function hash2(ix: number, iy: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h & 0xffff) / 0xffff
}

/** Smooth 2-D value noise, 0..1, unit wavelength. */
export function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const a = hash2(ix, iy)
  const b = hash2(ix + 1, iy)
  const c = hash2(ix, iy + 1)
  const d = hash2(ix + 1, iy + 1)
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}

/** Pigment-bleed noise at world (x, z) km, -1..1: three octaves, ~90 / 35 / 14 km. */
function bleedNoise(x: number, z: number): number {
  const n = valueNoise(x / 90, z / 90) * 0.55 + valueNoise(x / 35 + 17.3, z / 35 - 4.1) * 0.3
  return (n + valueNoise(x / 14 - 9.7, z / 14 + 31.2) * 0.15) * 2 - 1
}

/** Ink / granulation noise at world (x, z) km, 0..1: ~9 and ~4 km. Also used along the vector lines. */
export function inkNoise(x: number, z: number): number {
  return valueNoise(x / 9 + 51.1, z / 9 - 13.7) * 0.7 + valueNoise(x / 4 - 3.3, z / 4 + 77.9) * 0.3
}

/* ------------------------------------------------------------------ shaders */

const vertexShader = /* glsl */ `
  attribute vec4 aData; // grad east, grad south (m per km), bleed noise (-1..1), ink noise (0..1)
  uniform float uExag;
  uniform vec3 uLightDir;
  uniform vec3 uTint0;
  uniform vec3 uTint1;
  uniform vec3 uTint2;
  uniform vec3 uTint3;
  uniform vec4 uUvXform;
  varying float vH;
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec2 vNoise;
  #include <fog_pars_vertex>
  void main() {
    float k = 0.001 * uExag;
    float h = max(position.y, 0.0);
    vec3 p = vec3(position.x, h * k, position.z);

    // Very soft hill-shading relative to a flat surface (lowlands keep their wash).
    vec3 n = normalize(vec3(-aData.x * k, 1.0, -aData.y * k));
    float shade = clamp(1.0 + 0.6 * (dot(n, uLightDir) - uLightDir.y), 0.8, 1.14);

    // Hypsometric wash; the noise bends the boundaries (never inside the flat deltas).
    float e = h + aData.z * 280.0 * smoothstep(30.0, 350.0, h);
    float t1 = smoothstep(150.0, 950.0, e);
    float t2 = smoothstep(800.0, 1750.0, e);
    float t3 = smoothstep(1650.0, 2600.0, e);
    vec3 c = mix(uTint0, uTint1, t1);
    c = mix(c, uTint2, t2);
    c = mix(c, uTint3, t3);
    // Pigment pools a little where one wash thins out into the next.
    c *= 1.0 - 0.3 * (t1 * (1.0 - t1) + t2 * (1.0 - t2) + t3 * (1.0 - t3));
    // Granulation.
    c *= 0.95 + 0.1 * aData.w;
    vColor = c * shade;

    vH = h;
    vNoise = aData.zw;
    vUv = (position.xz - uUvXform.xy) * uUvXform.zw;
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const fragmentShader = /* glsl */ `
  uniform sampler2D uMask;
  uniform sampler2D uCoast;
  uniform sampler2D uProv;
  uniform vec2 uProvSize;
  uniform float uHi[${MAX_PROVINCES + 1}];
  uniform float uHiAny;
  uniform vec3 uLineLight;
  uniform vec3 uLineDark;
  uniform vec3 uCoastWash;
  uniform vec3 uWash;
  uniform float uInterval;
  uniform float uContourOpacity;
  varying float vH;
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec2 vNoise;
  #include <fog_pars_fragment>

  // Wash cover of one province texel: soaks out from the heart (g = 1) to the border (g = 0) as w goes 0 → 1.
  float provCover(ivec2 p, float n) {
    p = clamp(p, ivec2(0), ivec2(uProvSize) - 1);
    vec2 v = texelFetch(uProv, p, 0).rg;
    float w = uHi[min(int(v.r * 255.0 + 0.5), ${MAX_PROVINCES})];
    float front = 1.0 - w;
    return smoothstep(front - 0.04, front + 0.42, v.g + n) * min(1.0, w * 2.5);
  }

  void main() {
    // All derivatives first (before any discard / branch).
    float m = texture2D(uMask, vUv).r;
    float aw = max(fwidth(m), 1e-3);
    float f = vH / uInterval;
    float fw = max(fwidth(f), 1e-5);

    float alpha = smoothstep(0.5 - aw, 0.5 + aw, m);
    if (alpha < 0.004) discard;

    vec3 col = vColor;

    // A pale wash pooled along the inside of the coast, its width wandering with the ink noise.
    float cd = texture2D(uCoast, vUv).r * ${(255 / COAST_STEPS_PER_KM).toFixed(2)};
    col = mix(col, uCoastWash, 0.13 * (1.0 - smoothstep(0.0, 3.5 + 5.0 * vNoise.y, cd)));

    // Province ink wash.
    float hi = 0.0;
    if (uHiAny > 0.0) {
      vec2 t = vUv * uProvSize - 0.5;
      ivec2 b = ivec2(floor(t));
      float n = vNoise.x * 0.1;
      #ifdef LOW_TIER
        hi = provCover(ivec2(floor(t + 0.5)), n);
      #else
        vec2 q = fract(t);
        hi = mix(
          mix(provCover(b, n), provCover(b + ivec2(1, 0), n), q.x),
          mix(provCover(b + ivec2(0, 1), n), provCover(b + ivec2(1, 1), n), q.x),
          q.y
        );
      #endif
      col = mix(col, uWash, 0.4 * hi);
    }

    // Contours, hand-inked: thin, sparse, weight and opacity wandering along the line; every 5th is an index line.
    float idx = floor(f + 0.5);
    float major = 1.0 - step(0.5, abs(idx - 5.0 * floor(idx / 5.0 + 0.5)));
    float dpx = abs(fract(f + 0.5) - 0.5) / fw;
    float ink = vNoise.y;
    float halfW = mix(0.28, 0.5, major) * (0.65 + 0.7 * ink);
    float cover = 1.0 - smoothstep(halfW - 0.75, halfW + 0.75, dpx);
    // Thin out where lines crowd (distance / steep slopes): minor lines below ~6 px apart, index lines below ~6 px.
    float room = major > 0.5 ? 1.0 - smoothstep(0.6, 1.0, fw) : 1.0 - smoothstep(0.1, 0.18, fw);
    float a = cover * room * step(0.5, idx) * mix(0.42, 0.72, major) * (0.5 + 0.5 * ink);
    a *= uContourOpacity * (1.0 + 0.5 * hi);
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    vec3 lineCol = mix(uLineLight, uLineDark, smoothstep(0.1, 0.26, lum));
    col = mix(col, lineCol, clamp(a, 0.0, 1.0));

    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

export interface Terrain {
  mesh: Mesh
  setParams(p: Pick<TerrainParams, 'exaggeration' | 'contourInterval' | 'contourOpacity'>): void
  /** Highlight weight 0..1 of a province (by code; unknown codes are ignored). Cheap: one uniform. */
  setProvinceHighlight(code: string, weight: number): void
  dispose(): void
}

export interface TerrainOptions {
  /** Default 'high'. */
  tier?: QualityTier
}

type Land = Feature<MultiPolygon>

/**
 * Separable Gaussian blur of a window of the DEM (cartographic generalisation): contours drawn from the raw
 * DEM read as speckle at map scale; from a lightly smoothed field they read as clean, flowing lines.
 * Sea (≤ 0) stays 0 so the coast does not bleed. Returns the window (cols × rows), row-major.
 */
function smoothWindow(
  data: Float32Array,
  W: number,
  H: number,
  c0: number,
  r0: number,
  cols: number,
  rows: number,
  sigma: number,
): Float32Array {
  const rad = Math.max(1, Math.ceil(sigma * 3))
  const kernel = new Float32Array(rad * 2 + 1)
  let sum = 0
  for (let i = -rad; i <= rad; i++) {
    kernel[i + rad] = Math.exp(-(i * i) / (2 * sigma * sigma))
    sum += kernel[i + rad]
  }
  for (let i = 0; i < kernel.length; i++) kernel[i] /= sum
  // Padded window so the edges blur against real data.
  const pc = cols + rad * 2
  const pr = rows + rad * 2
  const src = new Float32Array(pc * pr)
  for (let y = 0; y < pr; y++) {
    const r = Math.min(H - 1, Math.max(0, r0 - rad + y))
    for (let x = 0; x < pc; x++) {
      const c = Math.min(W - 1, Math.max(0, c0 - rad + x))
      src[y * pc + x] = Math.max(0, data[r * W + c])
    }
  }
  const tmp = new Float32Array(pc * pr)
  for (let y = 0; y < pr; y++) {
    for (let x = rad; x < pc - rad; x++) {
      let v = 0
      for (let k = -rad; k <= rad; k++) v += src[y * pc + x + k] * kernel[k + rad]
      tmp[y * pc + x] = v
    }
  }
  const out = new Float32Array(cols * rows)
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const sx = x + rad
      if (src[(y + rad) * pc + sx] <= 0) continue
      let v = 0
      for (let k = -rad; k <= rad; k++) v += tmp[(y + rad + k) * pc + sx] * kernel[k + rad]
      out[y * cols + x] = v
    }
  }
  return out
}

function polygons(g: Polygon | MultiPolygon): Position[][][] {
  return g.type === 'Polygon' ? [g.coordinates] : g.coordinates
}

/**
 * Province-ID raster (row 0 = north, like the land mask): texel = index + 1 of the province whose interior
 * contains the texel centre, 0 elsewhere. Scanline fill with the even-odd rule, no anti-aliasing (a canvas
 * would blend neighbouring IDs into wrong ones along every border).
 */
function rasteriseIds(
  provinces: readonly ProvinceFeature[],
  w: number,
  h: number,
  lon0: number,
  lon1: number,
  lat0: number,
  lat1: number,
): Uint8Array {
  const ids = new Uint8Array(w * h)
  const sx = w / (lon1 - lon0)
  const sy = h / (lat1 - lat0)
  const rows: number[][] = Array.from({ length: h }, () => [])
  provinces.forEach((f, i) => {
    let yMin = h
    let yMax = -1
    for (const poly of polygons(f.geometry)) {
      for (const ring of poly) {
        for (let k = 1; k < ring.length; k++) {
          const x0 = (ring[k - 1][0] - lon0) * sx
          const y0 = (lat1 - ring[k - 1][1]) * sy
          const x1 = (ring[k][0] - lon0) * sx
          const y1 = (lat1 - ring[k][1]) * sy
          if (y0 === y1) continue
          // Rows whose centre (r + 0.5) lies in [min y, max y).
          const ra = Math.max(0, Math.ceil(Math.min(y0, y1) - 0.5))
          const rb = Math.min(h - 1, Math.ceil(Math.max(y0, y1) - 0.5) - 1)
          for (let r = ra; r <= rb; r++) rows[r].push(x0 + ((r + 0.5 - y0) / (y1 - y0)) * (x1 - x0))
          if (ra < yMin) yMin = ra
          if (rb > yMax) yMax = rb
        }
      }
    }
    for (let r = yMin; r <= yMax; r++) {
      const xs = rows[r]
      if (xs.length < 2) {
        xs.length = 0
        continue
      }
      xs.sort((a, b) => a - b)
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.max(0, Math.ceil(xs[k] - 0.5))
        const b = Math.min(w - 1, Math.ceil(xs[k + 1] - 0.5) - 1)
        if (b >= a) ids.fill(i + 1, r * w + a, r * w + b + 1)
      }
      xs.length = 0
    }
  })
  return ids
}

/**
 * Chamfer distance transform (texels, 1 / √2 steps, two raster passes): `seed` gives each texel its start value
 * (0 = outside, 0.5 = on an edge, Infinity = to be computed).
 */
function chamfer(w: number, h: number, seed: (i: number, x: number, y: number) => number): Float32Array {
  const D = 1.4142
  const dist = new Float32Array(w * h)
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) dist[i] = seed(i, x, y)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      let v = dist[i]
      if (v === 0) continue
      if (x > 0) v = Math.min(v, dist[i - 1] + 1)
      if (y > 0) {
        v = Math.min(v, dist[i - w] + 1)
        if (x > 0) v = Math.min(v, dist[i - w - 1] + D)
        if (x < w - 1) v = Math.min(v, dist[i - w + 1] + D)
      }
      dist[i] = v
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x
      let v = dist[i]
      if (v === 0) continue
      if (x < w - 1) v = Math.min(v, dist[i + 1] + 1)
      if (y < h - 1) {
        v = Math.min(v, dist[i + w] + 1)
        if (x < w - 1) v = Math.min(v, dist[i + w + 1] + D)
        if (x > 0) v = Math.min(v, dist[i + w - 1] + D)
      }
      dist[i] = v
    }
  }
  return dist
}

/**
 * Province raster (RG8: id, normalised distance to the own border) and coast distance (R8, km * 20) from the
 * ID raster. Border texels (a 4-neighbour of another id, or the raster edge) start at 0.5.
 */
function provinceRasters(ids: Uint8Array, w: number, h: number, kmPerTexel: number) {
  const differs = (i: number, x: number, y: number, other: (j: number) => boolean) =>
    x === 0 || y === 0 || x === w - 1 || y === h - 1 || other(i - 1) || other(i + 1) || other(i - w) || other(i + w)
  const own = chamfer(w, h, (i, x, y) => {
    const id = ids[i]
    if (id === 0) return 0
    return differs(i, x, y, (j) => ids[j] !== id) ? 0.5 : Infinity
  })
  const coast = chamfer(w, h, (i, x, y) => {
    if (ids[i] === 0) return 0
    return differs(i, x, y, (j) => ids[j] === 0) ? 0.5 : Infinity
  })
  const maxD = new Float32Array(256)
  for (let i = 0; i < ids.length; i++) if (own[i] > maxD[ids[i]]) maxD[ids[i]] = own[i]
  const rg = new Uint8Array(w * h * 2)
  const coastBytes = new Uint8Array(w * h)
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]
    rg[i * 2] = id
    if (id === 0) continue
    rg[i * 2 + 1] = Math.round((255 * own[i]) / Math.max(1, maxD[id]))
    coastBytes[i] = Math.min(255, Math.round(coast[i] * kmPerTexel * COAST_STEPS_PER_KM))
  }
  return { rg, coast: coastBytes }
}

/** Rasterise the national outline into an 8-bit coverage mask (row 0 = north), linear in lon/lat. */
function rasteriseMask(
  country: Land,
  w: number,
  h: number,
  lon0: number,
  lon1: number,
  lat0: number,
  lat1: number,
): Uint8Array {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const out = new Uint8Array(w * h)
  if (!ctx) return out.fill(255)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, w, h)
  const sx = w / (lon1 - lon0)
  const sy = h / (lat1 - lat0)
  const projection = geoTransform({
    point(x, y) {
      this.stream.point((x - lon0) * sx, (lat1 - y) * sy)
    },
  })
  ctx.beginPath()
  geoPath(projection, ctx)(country)
  ctx.fillStyle = '#fff'
  ctx.fill('evenodd')
  const px = ctx.getImageData(0, 0, w, h).data
  for (let i = 0; i < out.length; i++) out[i] = px[i * 4]
  // Release the backing store now rather than at GC (phones).
  canvas.width = canvas.height = 0
  return out
}

function dataTexture(data: Uint8Array, w: number, h: number, format: typeof RedFormat | typeof RGFormat, linear: boolean) {
  const tex = new DataTexture(data, w, h, format, UnsignedByteType)
  tex.unpackAlignment = 1 // rows are not a multiple of 4 bytes
  tex.minFilter = tex.magFilter = linear ? LinearFilter : NearestFilter
  tex.generateMipmaps = false
  tex.flipY = false
  tex.needsUpdate = true
  return tex
}

/**
 * @param provinces Province shapes for the highlight raster (the mainland variants: the archipelagos lie outside
 *   the mesh). At most MAX_PROVINCES.
 * @param opts.tier 'high' (default) or 'low' (phones: ≈ ¼ the vertices, coarser rasters, cheaper wash).
 */
export function buildTerrain(
  hf: Heightfield,
  country: Land,
  provinces: readonly ProvinceFeature[],
  params: TerrainParams,
  opts: TerrainOptions = {},
): Terrain {
  const tier = opts.tier ?? 'high'
  const { west, north, degPerPx: d, width: HW, height: HH } = hf.meta
  /** Heightmap pixels per grid step. */
  const s = Math.max(1, Math.round(GRID_DEG[tier] / d))
  const c0 = Math.max(0, Math.floor((MAINLAND.west - west) / d))
  const r0 = Math.max(0, Math.floor((north - MAINLAND.north) / d))
  const cols = Math.floor((Math.min(HW - 1, Math.ceil((MAINLAND.east - west) / d)) - c0) / s) + 1
  const rows = Math.floor((Math.min(HH - 1, Math.ceil((north - MAINLAND.south) / d)) - r0) / s) + 1
  const c1 = c0 + (cols - 1) * s
  const r1 = r0 + (rows - 1) * s
  const lonA = west + (c0 + 0.5) * d
  const lonB = west + (c1 + 0.5) * d
  const latA = north - (r0 + 0.5) * d // north edge
  const latB = north - (r1 + 0.5) * d // south edge

  // Land mask: texture for the shader (soft, AA edge) and CPU copy to skip sea triangles.
  const mw = (cols - 1) * MASK_SCALE
  const mh = (rows - 1) * MASK_SCALE
  const mask = rasteriseMask(country, mw, mh, lonA, lonB, latB, latA)

  // Per-vertex "near land": any mask texel within ±1 cell.
  const near = new Uint8Array(cols * rows)
  {
    const cw = cols - 1
    const ch = rows - 1
    const cell = new Uint8Array(cw * ch)
    for (let y = 0; y < mh; y++) {
      const cy = (y / MASK_SCALE) | 0
      for (let x = 0; x < mw; x++) if (mask[y * mw + x] > 8) cell[cy * cw + ((x / MASK_SCALE) | 0)] = 1
    }
    for (let j = 0; j < ch; j++) {
      for (let i = 0; i < cw; i++) {
        if (!cell[j * cw + i]) continue
        for (let dj = -1; dj <= 2; dj++) {
          for (let di = -1; di <= 2; di++) {
            const vi = i + di
            const vj = j + dj
            if (vi >= 0 && vj >= 0 && vi < cols && vj < rows) near[vj * cols + vi] = 1
          }
        }
      }
    }
  }

  // Triangles touching land, then only the vertices they use.
  const remap = new Int32Array(cols * rows).fill(-1)
  const quads: number[] = []
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i
      if (!(near[a] || near[a + 1] || near[a + cols] || near[a + cols + 1])) continue
      quads.push(a)
      remap[a] = remap[a + 1] = remap[a + cols] = remap[a + cols + 1] = 0
    }
  }
  let n = 0
  for (let k = 0; k < remap.length; k++) if (remap[k] === 0) remap[k] = n++

  const position = new Float32Array(n * 3)
  const data = new Float32Array(n * 4)
  const stepX = s * d * KM_PER_DEG_LON
  const stepZ = s * d * KM_PER_DEG_LAT
  // Smooth the full-resolution window, then sample it every s pixels.
  const ww = c1 - c0 + 1
  const smooth = smoothWindow(hf.data, HW, HH, c0, r0, ww, r1 - r0 + 1, SMOOTH_SIGMA_DEG / d)
  const H = (i: number, j: number) =>
    Math.max(0, smooth[Math.min(rows - 1, Math.max(0, j)) * s * ww + Math.min(cols - 1, Math.max(0, i)) * s])
  for (let j = 0; j < rows; j++) {
    const lat = north - (r0 + j * s + 0.5) * d
    for (let i = 0; i < cols; i++) {
      const k = remap[j * cols + i]
      if (k < 0) continue
      const [x, z] = lonLatToWorld(west + (c0 + i * s + 0.5) * d, lat)
      position[k * 3] = x
      position[k * 3 + 1] = H(i, j)
      position[k * 3 + 2] = z
      // Metres per km along +x (east) and +z (south).
      data[k * 4] = (H(i + 1, j) - H(i - 1, j)) / (2 * stepX)
      data[k * 4 + 1] = (H(i, j + 1) - H(i, j - 1)) / (2 * stepZ)
      data[k * 4 + 2] = bleedNoise(x, z)
      data[k * 4 + 3] = inkNoise(x, z)
    }
  }
  const index = n > 65535 ? new Uint32Array(quads.length * 6) : new Uint16Array(quads.length * 6)
  quads.forEach((q, t) => {
    const a = remap[q]
    const b = remap[q + 1]
    const c = remap[q + cols]
    const e = remap[q + cols + 1]
    index.set([a, c, b, b, c, e], t * 6)
  })

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('aData', new BufferAttribute(data, 4))
  geometry.setIndex(new BufferAttribute(index, 1))

  const maskTex = dataTexture(mask, mw, mh, RedFormat, true)

  // Province IDs + soak distance, and coast distance.
  const idScale = ID_SCALE[tier]
  const iw = (cols - 1) * idScale
  const ih = (rows - 1) * idScale
  const slots = provinces.slice(0, MAX_PROVINCES)
  const slotOf = new Map(slots.map((f, i) => [f.id, i + 1]))
  const ids = rasteriseIds(slots, iw, ih, lonA, lonB, latB, latA)
  const rasters = provinceRasters(ids, iw, ih, (stepX + stepZ) / 2 / idScale)
  const provTex = dataTexture(rasters.rg, iw, ih, RGFormat, false)
  const coastTex = dataTexture(rasters.coast, iw, ih, RedFormat, true)
  const hiWeights = new Float32Array(MAX_PROVINCES + 1)

  const [xA, zA] = lonLatToWorld(lonA, latA)
  const [xB, zB] = lonLatToWorld(lonB, latB)
  const col = (hex: string) => new Color(hex)
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    defines: tier === 'low' ? { LOW_TIER: '' } : {},
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        uMask: { value: null },
        uCoast: { value: null },
        uProv: { value: null },
        uTint0: { value: col(INK_PALETTE.low) },
        uTint1: { value: col(INK_PALETTE.mid) },
        uTint2: { value: col(INK_PALETTE.high) },
        uTint3: { value: col(INK_PALETTE.peak) },
        uLineLight: { value: col(INK_PALETTE.lineLight) },
        uLineDark: { value: col(INK_PALETTE.lineDark) },
        uCoastWash: { value: col(INK_PALETTE.coastWash) },
        uWash: { value: col(INK_PALETTE.wash) },
        uLightDir: { value: new Vector3(-0.75, 0.62, -0.55).normalize() },
        uInterval: { value: params.contourInterval },
        uContourOpacity: { value: params.contourOpacity },
        uExag: { value: params.exaggeration },
        uUvXform: { value: new Vector4(xA, zA, 1 / (xB - xA), 1 / (zB - zA)) },
        uProvSize: { value: new Vector2(iw, ih) },
        uHi: { value: hiWeights },
        uHiAny: { value: 0 },
      },
    ]),
    fog: true,
    transparent: true,
    depthWrite: true,
  })
  // UniformsUtils.merge clones values: keep the live weight array and textures by reference.
  material.uniforms.uMask.value = maskTex
  material.uniforms.uCoast.value = coastTex
  material.uniforms.uProv.value = provTex
  material.uniforms.uHi.value = hiWeights

  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 0

  return {
    mesh,
    setParams(p) {
      material.uniforms.uExag.value = p.exaggeration
      material.uniforms.uInterval.value = Math.max(1, p.contourInterval)
      material.uniforms.uContourOpacity.value = p.contourOpacity
    },
    setProvinceHighlight(code, weight) {
      const slot = slotOf.get(code)
      if (slot === undefined) return
      hiWeights[slot] = weight
      let any = 0
      for (let i = 1; i < hiWeights.length; i++) any = Math.max(any, hiWeights[i])
      material.uniforms.uHiAny.value = any
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      maskTex.dispose()
      provTex.dispose()
      coastTex.dispose()
    },
  }
}

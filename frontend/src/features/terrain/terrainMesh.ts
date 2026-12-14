/**
 * The land: one indexed grid at heightmap resolution over the mainland (incl. near-shore islands), drawn by a
 * shader as a very dark teal body with mild hill-shading and anti-aliased contour lines. Heights live in a
 * vertex attribute; the vertex shader displaces them by `uExag`, so exaggeration changes cost one uniform.
 * The sea is cut away by a land mask rasterised from loadGeo().country (the DEM only supplies heights), and
 * triangles that lie entirely at sea are never emitted.
 *
 * Province highlight: a per-province ID raster (R8, one byte per texel = province index + 1) in the same linear
 * lon/lat space as the land mask, plus one weight per province (uniform array, 0..1, animated by the scene).
 * The shader filters the weights bilinearly (four texel fetches), so edges stay soft and every province fades
 * on its own. Inside a lit province: a slightly lifted, faintly gold-warmed body, brighter contours and a soft
 * inner glow along the border (its width is constant in screen px).
 */
import { geoPath, geoTransform } from 'd3-geo'
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson'
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DataTexture,
  LinearFilter,
  Mesh,
  NearestFilter,
  RedFormat,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  UnsignedByteType,
  Vector2,
  Vector3,
} from 'three'

import type { ProvinceFeature } from '@/features/map/geo'

import { KM_PER_DEG_LAT, KM_PER_DEG_LON, lonLatToWorld, TERRAIN_PALETTE as P, type TerrainParams } from './contract'
import type { Heightfield } from './heightmap'

/** Mainland extent (degrees); the offshore archipelagos are drawn as lines and points instead. */
export const MAINLAND = { west: 102.1, east: 109.6, south: 8.4, north: 23.5 } as const

/** Height that counts as "peak" for colour emphasis (Fansipan reads ~2700 m; meta.maxElevation is outside VN). */
const PEAK_M = 2800

/** DEM smoothing for the mesh and contours, in heightmap pixels. */
const SMOOTH_SIGMA = 1.6

/** Land-mask texels per grid cell (each axis). */
const MASK_SCALE = 3

/** Province-ID texels per grid cell (each axis); ~0.7 km, the highlight edge is soft anyway. */
const ID_SCALE = 2

/** Highlight slots: index 0 = no province, 1..MAX_PROVINCES = province index + 1. */
export const MAX_PROVINCES = 40

const vertexShader = /* glsl */ `
  attribute float aHeight;
  attribute vec2 aGrad;
  uniform float uExag;
  varying float vHeight;
  varying vec2 vUv;
  varying vec3 vNormal;
  #include <fog_pars_vertex>
  void main() {
    float k = 0.001 * uExag;
    vec3 p = vec3(position.x, aHeight * k, position.z);
    vNormal = normalize(vec3(-aGrad.x * k, 1.0, -aGrad.y * k));
    vHeight = aHeight;
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const fragmentShader = /* glsl */ `
  uniform sampler2D uMask;
  uniform vec3 uLand;
  uniform vec3 uContour;
  uniform vec3 uContourPeak;
  uniform vec3 uLightDir;
  uniform float uInterval;
  uniform float uContourOpacity;
  uniform float uMaxH;
  uniform sampler2D uProv;
  uniform vec2 uProvSize;
  uniform float uHi[${MAX_PROVINCES + 1}];
  uniform float uHiAny;
  uniform vec3 uHiTint;
  varying float vHeight;
  varying vec2 vUv;
  varying vec3 vNormal;
  #include <fog_pars_fragment>

  // Coverage (0..1) of a contour family: lines at every integer of f, half-width in px.
  float contour(float f, float halfPx) {
    float fw = max(fwidth(f), 1e-5);
    float d = abs(fract(f + 0.5) - 0.5) / fw;
    return 1.0 - smoothstep(halfPx - 0.6, halfPx + 0.6, d);
  }

  float hiAt(ivec2 p) {
    p = clamp(p, ivec2(0), ivec2(uProvSize) - 1);
    int id = int(texelFetch(uProv, p, 0).r * 255.0 + 0.5);
    return uHi[min(id, ${MAX_PROVINCES})];
  }

  // Highlight weight with the province edge filtered bilinearly (weights, not IDs, are interpolated).
  float hiSmooth(vec2 t) {
    t -= 0.5;
    ivec2 b = ivec2(floor(t));
    vec2 f = fract(t);
    float a = hiAt(b);
    float c = hiAt(b + ivec2(1, 0));
    float d = hiAt(b + ivec2(0, 1));
    float e = hiAt(b + ivec2(1, 1));
    return mix(mix(a, c, f.x), mix(d, e, f.x), f.y);
  }

  void main() {
    float m = texture2D(uMask, vUv).r;
    float aw = max(fwidth(m), 1e-3);
    float alpha = smoothstep(0.5 - aw, 0.5 + aw, m);
    if (alpha < 0.004) discard;

    float h = max(vHeight, 0.0);
    float elev = clamp(h / uMaxH, 0.0, 1.0);

    // Province highlight (0 outside / when nothing is lit). Derivatives are taken before any branch.
    vec2 tp = vUv * uProvSize;
    vec2 tpw = fwidth(tp);
    float hi = 0.0;
    float rim = 0.0;
    if (uHiAny > 0.0) {
      hi = hiSmooth(tp);
      // Inner glow: how much lower the weight is ~14 px away (8 taps) = closeness to the border, inside only.
      float r = clamp(max(tpw.x, tpw.y) * 14.0, 1.5, 60.0);
      float ring = 0.0;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.785398;
        ring += hiAt(ivec2(floor(tp + vec2(cos(a), sin(a)) * r)));
      }
      rim = smoothstep(0.0, 0.55, hi - ring / 8.0);
    }

    // Hill-shading relative to a flat surface, so lowlands keep the base colour.
    vec3 n = normalize(vNormal);
    float flatDot = uLightDir.y;
    float shade = clamp(1.0 + 1.25 * (dot(n, uLightDir) - flatDot), 0.45, 1.6);
    vec3 col = uLand * 0.92 * shade * (0.9 + 0.4 * elev);
    // Lit province: a lifted teal body with a faint gold wash, a touch more at the border.
    col = col * (1.0 + 0.5 * hi) + uHiTint * (0.035 * hi + 0.11 * rim);

    // Contours. Level 0 (the coast, delta noise) is skipped; every 5th line is a stronger index contour.
    float f = (h - 0.5) / uInterval;
    float fw = fwidth(f);
    float idx = floor(f + 0.5);
    float minorLine = contour(f, 0.45) * (1.0 - smoothstep(0.14, 0.4, fw));
    float majorLine = contour(f / 5.0, 0.85) * (1.0 - smoothstep(0.9, 2.2, fw));
    float line = max(minorLine * 0.55, majorLine);
    line *= step(0.5, idx) * (1.0 + 0.6 * hi);
    float glowUp = mix(0.32, 1.0, max(smoothstep(0.0, 0.45, elev), 0.45 * hi));
    vec3 lineCol = mix(uContour, uContourPeak, smoothstep(0.05, 0.8, elev));
    col = mix(col, lineCol, clamp(line * glowUp * uContourOpacity * 1.35, 0.0, 1.0));

    gl_FragColor = vec4(col, alpha);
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

type Land = Feature<MultiPolygon>

/**
 * Separable Gaussian blur of a window of the DEM (cartographic generalisation): contours drawn from the raw
 * 1.4 km DEM read as speckle at map scale; from a lightly smoothed field they read as clean, flowing lines.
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
  const rad = Math.ceil(sigma * 3)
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
        ids.fill(i + 1, r * w + a, r * w + b + 1)
      }
      xs.length = 0
    }
  })
  return ids
}

/** Rasterise the national outline onto a canvas whose pixels map linearly to lon/lat. */
function rasterise(
  country: Land,
  w: number,
  h: number,
  lon0: number,
  lon1: number,
  lat0: number,
  lat1: number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('2D canvas unavailable')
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
  return canvas
}

/**
 * @param provinces Province shapes for the highlight raster (the mainland variants: the archipelagos lie outside
 *   the mesh). At most MAX_PROVINCES.
 */
export function buildTerrain(
  hf: Heightfield,
  country: Land,
  provinces: readonly ProvinceFeature[],
  params: TerrainParams,
): Terrain {
  const { west, north, degPerPx: d, width: HW } = hf.meta
  const c0 = Math.max(0, Math.floor((MAINLAND.west - west) / d))
  const c1 = Math.min(HW - 1, Math.ceil((MAINLAND.east - west) / d))
  const r0 = Math.max(0, Math.floor((north - MAINLAND.north) / d))
  const r1 = Math.min(hf.meta.height - 1, Math.ceil((north - MAINLAND.south) / d))
  const cols = c1 - c0 + 1
  const rows = r1 - r0 + 1
  const lonA = west + (c0 + 0.5) * d
  const lonB = west + (c1 + 0.5) * d
  const latA = north - (r0 + 0.5) * d // north edge
  const latB = north - (r1 + 0.5) * d // south edge

  // Land mask: texture for the shader (soft, AA edge) and CPU copy to skip sea triangles.
  const mw = (cols - 1) * MASK_SCALE
  const mh = (rows - 1) * MASK_SCALE
  const maskCanvas = rasterise(country, mw, mh, lonA, lonB, latB, latA)
  const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true })
  const maskPx = maskCtx ? maskCtx.getImageData(0, 0, mw, mh).data : new Uint8ClampedArray(mw * mh * 4).fill(255)

  // Per-vertex "near land": any mask texel within ±1 cell.
  const near = new Uint8Array(cols * rows)
  {
    // Cell-level occupancy first (mw/MASK_SCALE × mh/MASK_SCALE cells), then dilate to vertices.
    const cw = cols - 1
    const ch = rows - 1
    const cell = new Uint8Array(cw * ch)
    for (let y = 0; y < mh; y++) {
      const cy = (y / MASK_SCALE) | 0
      for (let x = 0; x < mw; x++) {
        if (maskPx[(y * mw + x) * 4] > 8) cell[cy * cw + ((x / MASK_SCALE) | 0)] = 1
      }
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

  const n = cols * rows
  const position = new Float32Array(n * 3)
  const uv = new Float32Array(n * 2)
  const height = new Float32Array(n)
  const grad = new Float32Array(n * 2)
  const dxKm = d * KM_PER_DEG_LON
  const dzKm = d * KM_PER_DEG_LAT
  const smooth = smoothWindow(hf.data, HW, hf.meta.height, c0, r0, cols, rows, SMOOTH_SIGMA)
  const H = (c: number, r: number) =>
    smooth[(Math.min(r1, Math.max(r0, r)) - r0) * cols + (Math.min(c1, Math.max(c0, c)) - c0)]
  for (let j = 0; j < rows; j++) {
    const r = r0 + j
    const lat = north - (r + 0.5) * d
    for (let i = 0; i < cols; i++) {
      const c = c0 + i
      const k = j * cols + i
      const [x, z] = lonLatToWorld(west + (c + 0.5) * d, lat)
      position[k * 3] = x
      position[k * 3 + 2] = z
      uv[k * 2] = i / (cols - 1)
      uv[k * 2 + 1] = j / (rows - 1)
      const hgt = Math.max(0, H(c, r))
      height[k] = hgt
      // Metres per km along +x (east) and +z (south).
      grad[k * 2] = (Math.max(0, H(c + 1, r)) - Math.max(0, H(c - 1, r))) / (2 * dxKm)
      grad[k * 2 + 1] = (Math.max(0, H(c, r + 1)) - Math.max(0, H(c, r - 1))) / (2 * dzKm)
    }
  }

  const index: number[] = []
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i
      const b = a + 1
      const c = a + cols
      const e = c + 1
      if (!(near[a] || near[b] || near[c] || near[e])) continue
      index.push(a, c, b, b, c, e)
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('uv', new BufferAttribute(uv, 2))
  geometry.setAttribute('aHeight', new BufferAttribute(height, 1))
  geometry.setAttribute('aGrad', new BufferAttribute(grad, 2))
  geometry.setIndex(new BufferAttribute(new Uint32Array(index), 1))

  const maskTex = new CanvasTexture(maskCanvas)
  maskTex.flipY = false
  maskTex.generateMipmaps = false
  maskTex.minFilter = LinearFilter
  maskTex.magFilter = LinearFilter

  // Province IDs for the highlight.
  const iw = (cols - 1) * ID_SCALE
  const ih = (rows - 1) * ID_SCALE
  const slots = provinces.slice(0, MAX_PROVINCES)
  const slotOf = new Map(slots.map((f, i) => [f.id, i + 1]))
  const idTex = new DataTexture(rasteriseIds(slots, iw, ih, lonA, lonB, latB, latA), iw, ih, RedFormat, UnsignedByteType)
  idTex.unpackAlignment = 1 // rows are not a multiple of 4 bytes
  idTex.minFilter = NearestFilter
  idTex.magFilter = NearestFilter
  idTex.generateMipmaps = false
  idTex.needsUpdate = true
  const hiWeights = new Float32Array(MAX_PROVINCES + 1)

  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        uMask: { value: null },
        uLand: { value: new Color(P.land) },
        uContour: { value: new Color(P.contour) },
        uContourPeak: { value: new Color(P.contourPeak) },
        uLightDir: { value: new Vector3(-0.75, 0.62, -0.55).normalize() },
        uInterval: { value: params.contourInterval },
        uContourOpacity: { value: params.contourOpacity },
        uMaxH: { value: PEAK_M },
        uExag: { value: params.exaggeration },
        uProv: { value: null },
        uProvSize: { value: new Vector2(iw, ih) },
        uHi: { value: hiWeights },
        uHiAny: { value: 0 },
        uHiTint: { value: new Color(P.contourPeak) },
      },
    ]),
    fog: true,
    transparent: true,
    depthWrite: true,
  })
  material.uniforms.uMask.value = maskTex
  // UniformsUtils.merge clones values: keep the live weight array and texture by reference.
  material.uniforms.uProv.value = idTex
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
      idTex.dispose()
    },
  }
}

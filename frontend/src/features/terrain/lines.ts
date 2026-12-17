/**
 * Vector layers draped on the relief, all from loadGeo() (territory rule: never any other source), drawn as ink
 * on silk (no glow, nothing relies on bloom):
 *   - the national outline (coast + land border, Hoàng Sa and Trường Sa included) as a thin warm-cream ink line
 *     whose density wanders along its length (per-segment colour from a noise field), plus a very faint wider
 *     wash beside it ('high' tier only; the land mesh adds a pale wash inside the coast);
 *   - shared province borders, barely there;
 *   - one small soft dot per island of the offshore archipelagos, so they stay findable when zoomed out;
 *   - highlight outlines: the full mainland ring of one province as a slightly stronger sand-gold ink line, built
 *     the first time the province is lit and faded by its weight (no halo, no breathing). The archipelagos are
 *     never part of them.
 * Segments are densified (~1 km 'high', ~2.5 km 'low') and lifted above the highest DEM pixel around them, so
 * they never sink into the mesh. Exaggeration changes recompute the y values only.
 */
import type { MultiPolygon, Polygon, Position } from 'geojson'
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  Points,
  PointsMaterial,
  SRGBColorSpace,
} from 'three'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'

import type { GeoData } from '@/features/map/geo'

import { KM_PER_DEG_LAT, KM_PER_DEG_LON, lonLatToWorld } from './contract'
import type { Heightfield } from './heightmap'
import type { QualityTier } from './quality'
import { inkNoise } from './terrainMesh'

/** Densification step per tier, km. */
const STEP_KM: Record<QualityTier, number> = { high: 1.0, low: 2.5 }
const LIFT_KM = 0.25

/** Ink colours (brand tokens, src/index.css). */
const INK = {
  /** National outline: cream, thinning toward teal-deep where the brush runs dry. */
  coast: '#fbf5ea',
  coastDry: '#0d535f',
  /** Province borders. */
  border: '#cfe5e2',
  /** Lit province outline (sand-gold, lifted toward gold-pale). */
  highlight: '#e6c787',
  /** Archipelago dots. */
  island: '#fbf5ea',
} as const

/** lon/lat pairs, two per segment (flat: lon0, lat0, lon1, lat1, ...). */
type SegmentList = number[]

function pushDensified(out: SegmentList, a: Position, b: Position, stepKm: number): void {
  const dx = (b[0] - a[0]) * KM_PER_DEG_LON
  const dz = (b[1] - a[1]) * KM_PER_DEG_LAT
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / stepKm))
  let pLon = a[0]
  let pLat = a[1]
  for (let s = 1; s <= steps; s++) {
    const t = s / steps
    const lon = a[0] + (b[0] - a[0]) * t
    const lat = a[1] + (b[1] - a[1]) * t
    out.push(pLon, pLat, lon, lat)
    pLon = lon
    pLat = lat
  }
}

function polygons(g: Polygon | MultiPolygon): Position[][][] {
  return g.type === 'Polygon' ? [g.coordinates] : g.coordinates
}

function ringSegments(g: Polygon | MultiPolygon, stepKm: number, pick?: (poly: Position[][]) => Position[][] | null): SegmentList {
  const out: SegmentList = []
  for (const source of polygons(g)) {
    const poly = pick ? pick(source) : source
    if (!poly) continue
    for (const ring of poly) {
      for (let i = 1; i < ring.length; i++) pushDensified(out, ring[i - 1], ring[i], stepKm)
    }
  }
  return out
}

/**
 * Hoàng Sa / Trường Sa are drawn compact, like the client's reference map (docs/references/Assest/Tham khảo kích
 * thước…): each archipelago is shrunk about its own centre (CLUSTER_SCALE: the gaps between islets, so its
 * internal layout stays true), and each islet about its own centre (ISLAND_SCALE, of its source size). At journey
 * zoom the true spread and full-size rings took a quarter of the frame.
 */
const CLUSTER_SCALE = 0.62
const ISLAND_SCALE = 0.5
/** Hoàng Sa lies north of this latitude, Trường Sa south of it. */
const ARCHIPELAGO_SPLIT_LAT = 14

function ringCentre(ring: Position[]): [number, number] {
  let lon = 0
  let lat = 0
  for (const p of ring) {
    lon += p[0]
    lat += p[1]
  }
  return [lon / ring.length, lat / ring.length]
}

/**
 * Hoàng Sa / Trường Sa rings: east of OFFSHORE_LON, or the far-south banks just west of it (Bãi Tư Chính ~109.9°E;
 * the mainland's south-east coast stays west of 109.3°E below 11°N).
 */
const isOffshore = (lon: number, lat: number) => lon > OFFSHORE_LON || (lat < 10.5 && lon > 109.4)

const mainlandOnly = (poly: Position[][]) => (isOffshore(...ringCentre(poly[0])) ? null : poly)

/** Compacts the archipelagos (see CLUSTER_SCALE); anchors = bbox centres of geo.archipelagos. */
function archipelagoCompactor(geo: GeoData) {
  const anchors = { north: [0, 0], south: [0, 0] }
  for (const f of geo.archipelagos) {
    let x0 = Infinity
    let x1 = -Infinity
    let y0 = Infinity
    let y1 = -Infinity
    for (const poly of polygons(f.geometry)) {
      for (const p of poly[0]) {
        x0 = Math.min(x0, p[0])
        x1 = Math.max(x1, p[0])
        y0 = Math.min(y0, p[1])
        y1 = Math.max(y1, p[1])
      }
    }
    const c = [(x0 + x1) / 2, (y0 + y1) / 2]
    anchors[c[1] > ARCHIPELAGO_SPLIT_LAT ? 'north' : 'south'] = c
  }
  const centre = (lon: number, lat: number): [number, number] => {
    const [ax, ay] = anchors[lat > ARCHIPELAGO_SPLIT_LAT ? 'north' : 'south']
    return [ax + (lon - ax) * CLUSTER_SCALE, ay + (lat - ay) * CLUSTER_SCALE]
  }
  const k = CLUSTER_SCALE * ISLAND_SCALE
  return {
    centre,
    /** Offshore polygons only (null for the mainland ones), moved and shrunk. */
    polygon(poly: Position[][]): Position[][] | null {
      const [cx, cy] = ringCentre(poly[0])
      if (!isOffshore(cx, cy)) return null
      const [nx, ny] = centre(cx, cy)
      return poly.map((ring) => ring.map((p) => [nx + (p[0] - cx) * k, ny + (p[1] - cy) * k]))
    },
  }
}

/** Province borders = segments used by two provinces (TopoJSON arcs give shared edges identical coordinates). */
function borderSegments(geo: GeoData, stepKm: number): SegmentList {
  const key = (a: Position, b: Position) => {
    const ka = `${a[0].toFixed(6)},${a[1].toFixed(6)}`
    const kb = `${b[0].toFixed(6)},${b[1].toFixed(6)}`
    return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`
  }
  const seen = new Map<string, { a: Position; b: Position; n: number }>()
  for (const f of geo.provinces) {
    for (const poly of polygons(f.geometry)) {
      for (const ring of poly) {
        for (let i = 1; i < ring.length; i++) {
          const k = key(ring[i - 1], ring[i])
          const e = seen.get(k)
          if (e) e.n++
          else seen.set(k, { a: ring[i - 1], b: ring[i], n: 1 })
        }
      }
    }
  }
  const out: SegmentList = []
  for (const e of seen.values()) if (e.n >= 2) pushDensified(out, e.a, e.b, stepKm)
  return out
}

/** One point per island polygon of Hoàng Sa and Trường Sa (ring average is close enough at this size). */
function islandPoints(geo: GeoData, place: (lon: number, lat: number) => [number, number]): number[] {
  const out: number[] = []
  for (const f of geo.archipelagos) {
    for (const poly of polygons(f.geometry)) {
      out.push(...place(...ringCentre(poly[0])))
    }
  }
  return out
}

function positions(lonLat: number[], hf: Heightfield, exag: number, lift: number): Float32Array {
  const out = new Float32Array((lonLat.length / 2) * 3)
  const k = exag / 1000
  for (let i = 0, o = 0; i < lonLat.length; i += 2, o += 3) {
    const [x, z] = lonLatToWorld(lonLat[i], lonLat[i + 1])
    out[o] = x
    out[o + 1] = Math.max(0, hf.sampleMax(lonLat[i], lonLat[i + 1])) * k + lift
    out[o + 2] = z
  }
  return out
}

/**
 * Per-vertex ink density along a segment list (linear RGB, 3 floats per point): `ink` mixed toward `dry` by a
 * noise field, so a line thickens and fades like a brush stroke and neighbouring segments agree.
 */
/** Everything east of this longitude is Hoàng Sa / Trường Sa (the mainland ends near 109.5°E). */
const OFFSHORE_LON = 110

function inkColors(lonLat: SegmentList, ink: string, dry: string, minInk: number): Float32Array {
  const a = new Color(ink)
  const b = new Color(dry)
  const c = new Color()
  const out = new Float32Array((lonLat.length / 2) * 3)
  for (let i = 0, o = 0; i < lonLat.length; i += 2, o += 3) {
    const [x, z] = lonLatToWorld(lonLat[i], lonLat[i + 1])
    const v = Math.min(1, Math.max(0, (inkNoise(x * 1.6, z * 1.6) - 0.2) / 0.6))
    c.lerpColors(b, a, minInk + (1 - minInk) * v)
    // Offshore archipelagos (east of 110°E): a lighter hand, so dozens of tiny rings don't outshine the mainland.
    if (lonLat[i] > OFFSHORE_LON) c.lerp(b, 0.5)
    out[o] = c.r
    out[o + 1] = c.g
    out[o + 2] = c.b
  }
  return out
}

function dotTexture(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    // A soft ink dot: dense centre, feathered edge (no glow).
    g.addColorStop(0, 'rgba(255,255,255,0.95)')
    g.addColorStop(0.35, 'rgba(255,255,255,0.7)')
    g.addColorStop(0.7, 'rgba(255,255,255,0.15)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

export interface GeoLines {
  group: Group
  setExaggeration(exag: number): void
  setProvincesVisible(v: boolean): void
  setResolution(w: number, h: number): void
  /** Outline of one province (by code) at weight 0..1. `time` is accepted for compatibility and ignored. */
  setProvinceHighlight(code: string, weight: number, time?: number): void
  /**
   * Build one province's outline ahead of time (densify, sample heights, colour): done lazily on first light it
   * costs a visible stall on slow CPUs (≈ 80–150 ms at 4× slowdown). It is drawn once at zero opacity so its
   * buffers reach the GPU, then hidden by afterRender().
   */
  prepareProvince(code: string): void
  /** Call after each rendered frame: hides outlines that were only drawn to upload them. */
  afterRender(): void
  dispose(): void
}

interface ProvinceOutline {
  lonLat: SegmentList
  geom: LineSegmentsGeometry
  core: LineMaterial
  coreLine: LineSegments2
}

export interface LinesOptions {
  /** Default 'high'. 'low' = coarser densification, no outline wash. */
  tier?: QualityTier
}

export function buildLines(geo: GeoData, hf: Heightfield, exag: number, opts: LinesOptions = {}): GeoLines {
  const tier = opts.tier ?? 'high'
  const stepKm = STEP_KM[tier]
  const group = new Group()
  const outline = ringSegments(geo.country.geometry, stepKm, mainlandOnly)
  const compact = archipelagoCompactor(geo)
  const offshore = ringSegments(geo.country.geometry, stepKm, compact.polygon)
  const borders = borderSegments(geo, stepKm)
  const islands = islandPoints(geo, compact.centre)

  const coastGeom = new LineSegmentsGeometry()
  const offshoreGeom = new LineSegmentsGeometry()
  const borderGeom = new LineSegmentsGeometry()
  const islandGeom = new BufferGeometry()

  coastGeom.setColors(inkColors(outline, INK.coast, INK.coastDry, 0.55))
  offshoreGeom.setColors(inkColors(offshore, INK.coast, INK.coastDry, 0.55))
  // White base colour: the per-vertex ink colours carry it.
  const coastCore = new LineMaterial({
    color: 0xffffff,
    vertexColors: true,
    fog: true,
    linewidth: 1.0,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  })
  // The very soft wash beside the ink line (no glow): wide, almost transparent.
  const coastWash = new LineMaterial({
    color: INK.coast,
    fog: true,
    linewidth: 4,
    transparent: true,
    opacity: 0.035,
    depthWrite: false,
  })
  // The archipelagos: a finer pen than the coast, and no wash.
  const offshoreMat = new LineMaterial({
    color: 0xffffff,
    vertexColors: true,
    fog: true,
    linewidth: 0.7,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  })
  const borderMat = new LineMaterial({
    color: INK.border,
    fog: true,
    linewidth: 0.75,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
  })
  const islandTex = dotTexture()
  const islandMat = new PointsMaterial({
    color: new Color(INK.island),
    map: islandTex,
    size: 2,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  })

  const core = new LineSegments2(coastGeom, coastCore)
  const border = new LineSegments2(borderGeom, borderMat)
  const points = new Points(islandGeom, islandMat)
  const layers: [LineSegments2 | Points, number][] = [
    [border, 1],
    [core, 3],
    [new LineSegments2(offshoreGeom, offshoreMat), 3],
    [points, 3],
  ]
  if (tier === 'high') layers.push([new LineSegments2(coastGeom, coastWash), 2])
  for (const [o, order] of layers) {
    o.renderOrder = order
    o.frustumCulled = false
    group.add(o)
  }

  const resolution = { w: 1, h: 1 }
  let exaggeration = exag
  const lift = (e: number) => LIFT_KM + e * 0.02
  const outlines = new Map<string, ProvinceOutline>()
  /** Outlines drawn invisibly for one frame (prepareProvince), to hide again after it. */
  const uploading = new Set<ProvinceOutline>()
  const mainland = new Map(geo.mainland.map((f) => [f.id, f]))

  function provinceOutline(code: string): ProvinceOutline | null {
    const known = outlines.get(code)
    if (known) return known
    const f = mainland.get(code)
    if (!f) return null
    const lonLat = ringSegments(f.geometry, stepKm)
    const geom = new LineSegmentsGeometry()
    geom.setPositions(positions(lonLat, hf, exaggeration, lift(exaggeration)))
    geom.setColors(inkColors(lonLat, INK.highlight, INK.coastDry, 0.6))
    const core = new LineMaterial({
      color: 0xffffff,
      vertexColors: true,
      fog: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      linewidth: 1.3,
    })
    core.resolution.set(resolution.w, resolution.h)
    const coreLine = new LineSegments2(geom, core)
    // Over the faint borders and the coastline, so a lit province reads as one ring.
    coreLine.renderOrder = 3.5
    coreLine.frustumCulled = false
    coreLine.visible = false
    group.add(coreLine)
    const po = { lonLat, geom, core, coreLine }
    outlines.set(code, po)
    return po
  }

  function setExaggeration(e: number): void {
    exaggeration = e
    // Lift grows a little with exaggeration so steep slopes between samples stay covered.
    const l = lift(e)
    coastGeom.setPositions(positions(outline, hf, e, l))
    offshoreGeom.setPositions(positions(offshore, hf, e, l))
    borderGeom.setPositions(positions(borders, hf, e, l))
    islandGeom.setAttribute('position', new BufferAttribute(positions(islands, hf, e, l), 3))
    for (const o of outlines.values()) o.geom.setPositions(positions(o.lonLat, hf, e, l))
  }
  setExaggeration(exag)

  return {
    group,
    setExaggeration,
    setProvincesVisible(v) {
      border.visible = v
    },
    setResolution(w, h) {
      resolution.w = w
      resolution.h = h
      for (const m of [coastCore, coastWash, offshoreMat, borderMat]) m.resolution.set(w, h)
      for (const o of outlines.values()) o.core.resolution.set(w, h)
    },
    setProvinceHighlight(code, weight) {
      const o = weight > 0 ? provinceOutline(code) : outlines.get(code)
      if (!o) return
      const on = weight > 0.001
      uploading.delete(o)
      o.coreLine.visible = on
      if (on) o.core.opacity = 0.6 * weight
    },
    prepareProvince(code) {
      if (outlines.has(code)) return
      const o = provinceOutline(code)
      if (!o) return
      o.core.opacity = 0
      o.coreLine.visible = true
      uploading.add(o)
    },
    afterRender() {
      if (uploading.size === 0) return
      uploading.forEach((o) => {
        o.coreLine.visible = false
      })
      uploading.clear()
    },
    dispose() {
      for (const g of [coastGeom, offshoreGeom, borderGeom, islandGeom]) g.dispose()
      for (const m of [coastCore, coastWash, offshoreMat, borderMat, islandMat]) m.dispose()
      for (const o of outlines.values()) {
        o.geom.dispose()
        o.core.dispose()
      }
      islandTex.dispose()
    },
  }
}

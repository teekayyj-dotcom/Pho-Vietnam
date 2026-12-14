/**
 * Vector layers draped on the relief, all from loadGeo() (territory rule: never any other source):
 *   - the national outline (coast + land border, Hoàng Sa and Trường Sa included) as a thin steam-white core
 *     with a wider faint halo (bloom adds the glow);
 *   - shared province borders, faint (segments that two provinces have in common);
 *   - one screen-sized point per island of the offshore archipelagos, so they stay visible at any zoom;
 *   - highlight outlines: the full mainland ring of one province (gold core + soft halo), built the first time
 *     the province is lit and faded by its weight. The archipelagos are never part of them.
 * Segments are densified to ~1 km and lifted above the highest DEM pixel around them, so they never sink
 * into the mesh. Exaggeration changes recompute the y values only.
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

import { KM_PER_DEG_LAT, KM_PER_DEG_LON, lonLatToWorld, TERRAIN_PALETTE as P } from './contract'
import type { Heightfield } from './heightmap'

const MAX_STEP_KM = 1.0
const LIFT_KM = 0.25

/** lon/lat pairs, two per segment (flat: lon0, lat0, lon1, lat1, ...). */
type SegmentList = number[]

function pushDensified(out: SegmentList, a: Position, b: Position): void {
  const dx = (b[0] - a[0]) * KM_PER_DEG_LON
  const dz = (b[1] - a[1]) * KM_PER_DEG_LAT
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / MAX_STEP_KM))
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

function ringSegments(g: Polygon | MultiPolygon): SegmentList {
  const out: SegmentList = []
  for (const poly of polygons(g)) {
    for (const ring of poly) {
      for (let i = 1; i < ring.length; i++) pushDensified(out, ring[i - 1], ring[i])
    }
  }
  return out
}

function outlineSegments(geo: GeoData): SegmentList {
  const out: SegmentList = []
  for (const poly of polygons(geo.country.geometry)) {
    for (const ring of poly) {
      for (let i = 1; i < ring.length; i++) pushDensified(out, ring[i - 1], ring[i])
    }
  }
  return out
}

/** Province borders = segments used by two provinces (TopoJSON arcs give shared edges identical coordinates). */
function borderSegments(geo: GeoData): SegmentList {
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
  for (const e of seen.values()) if (e.n >= 2) pushDensified(out, e.a, e.b)
  return out
}

/** One point per island polygon of Hoàng Sa and Trường Sa (ring average is close enough at this size). */
function islandPoints(geo: GeoData): number[] {
  const out: number[] = []
  for (const f of geo.archipelagos) {
    for (const poly of polygons(f.geometry)) {
      const ring = poly[0]
      let lon = 0
      let lat = 0
      for (const p of ring) {
        lon += p[0]
        lat += p[1]
      }
      out.push(lon / ring.length, lat / ring.length)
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

function dotTexture(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.28, 'rgba(255,255,255,0.9)')
    g.addColorStop(0.5, 'rgba(255,255,255,0.25)')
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
  /** Outline of one province (by code) at weight 0..1; `time` (s) drives a slow breathing of the halo. */
  setProvinceHighlight(code: string, weight: number, time: number): void
  dispose(): void
}

interface ProvinceOutline {
  lonLat: SegmentList
  geom: LineSegmentsGeometry
  core: LineMaterial
  halo: LineMaterial
  coreLine: LineSegments2
  haloLine: LineSegments2
}

export function buildLines(geo: GeoData, hf: Heightfield, exag: number): GeoLines {
  const group = new Group()
  const outline = outlineSegments(geo)
  const borders = borderSegments(geo)
  const islands = islandPoints(geo)

  const coastGeom = new LineSegmentsGeometry()
  const borderGeom = new LineSegmentsGeometry()
  const islandGeom = new BufferGeometry()

  const coastCore = new LineMaterial({
    color: P.coast,
    fog: true,
    linewidth: 1.1,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  })
  const coastHalo = new LineMaterial({
    color: P.coast,
    fog: true,
    linewidth: 3.2,
    transparent: true,
    opacity: 0.06,
    depthWrite: false,
  })
  const borderMat = new LineMaterial({
    color: P.border,
    fog: true,
    linewidth: 0.9,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  })
  const islandTex = dotTexture()
  const islandMat = new PointsMaterial({
    color: new Color(P.coast),
    map: islandTex,
    size: 4,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  })

  const halo = new LineSegments2(coastGeom, coastHalo)
  const core = new LineSegments2(coastGeom, coastCore)
  const border = new LineSegments2(borderGeom, borderMat)
  const points = new Points(islandGeom, islandMat)
  for (const [o, order] of [
    [border, 1],
    [halo, 2],
    [core, 3],
    [points, 3],
  ] as const) {
    o.renderOrder = order
    o.frustumCulled = false
    group.add(o)
  }

  const resolution = { w: 1, h: 1 }
  let exaggeration = exag
  const lift = (e: number) => LIFT_KM + e * 0.02
  const outlines = new Map<string, ProvinceOutline>()
  const mainland = new Map(geo.mainland.map((f) => [f.id, f]))

  function provinceOutline(code: string): ProvinceOutline | null {
    const known = outlines.get(code)
    if (known) return known
    const f = mainland.get(code)
    if (!f) return null
    const lonLat = ringSegments(f.geometry)
    const geom = new LineSegmentsGeometry()
    geom.setPositions(positions(lonLat, hf, exaggeration, lift(exaggeration)))
    const common = { color: P.contour, fog: true, transparent: true, opacity: 0, depthWrite: false }
    const core = new LineMaterial({ ...common, linewidth: 1.5 })
    const halo = new LineMaterial({ ...common, linewidth: 7 })
    for (const m of [core, halo]) m.resolution.set(resolution.w, resolution.h)
    const haloLine = new LineSegments2(geom, halo)
    const coreLine = new LineSegments2(geom, core)
    // Above the faint borders; the core over the coastline so a lit province reads as one gold ring.
    haloLine.renderOrder = 2
    coreLine.renderOrder = 3.5
    for (const o of [haloLine, coreLine]) {
      o.frustumCulled = false
      o.visible = false
      group.add(o)
    }
    const po = { lonLat, geom, core, halo, coreLine, haloLine }
    outlines.set(code, po)
    return po
  }

  function setExaggeration(e: number): void {
    exaggeration = e
    // Lift grows a little with exaggeration so steep slopes between samples stay covered.
    const l = lift(e)
    coastGeom.setPositions(positions(outline, hf, e, l))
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
      for (const m of [coastCore, coastHalo, borderMat]) m.resolution.set(w, h)
      for (const o of outlines.values()) for (const m of [o.core, o.halo]) m.resolution.set(w, h)
    },
    setProvinceHighlight(code, weight, time) {
      const o = weight > 0 ? provinceOutline(code) : outlines.get(code)
      if (!o) return
      const on = weight > 0.001
      o.coreLine.visible = o.haloLine.visible = on
      if (!on) return
      const breath = 0.85 + 0.15 * Math.sin(time * 1.6)
      o.core.opacity = 0.85 * weight
      o.halo.opacity = 0.13 * weight * breath
    },
    dispose() {
      for (const g of [coastGeom, borderGeom, islandGeom]) g.dispose()
      for (const m of [coastCore, coastHalo, borderMat, islandMat]) m.dispose()
      for (const o of outlines.values()) {
        o.geom.dispose()
        o.core.dispose()
        o.halo.dispose()
      }
      islandTex.dispose()
    },
  }
}

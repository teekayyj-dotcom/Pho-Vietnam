import { type GeoPath, type GeoProjection, geoMercator, geoPath } from 'd3-geo'

import { ARCHIPELAGO_PARENT, type ArchipelagoId, type ArchipelagoParent } from './archipelagos'
import { type Bounds, type Rect, unionBounds } from './bounds'
import type { ArchipelagoFeature, GeoData, ProvinceFeature } from './geo'

/** docs/architecture.md §6.4: landscape shows the archipelagos in place; portrait shows them in insets. */
export type MapLayout = 'landscape' | 'portrait'

export interface InsetBox extends Rect {
  id: ArchipelagoId
  parent: ArchipelagoParent
  /** Island outlines fitted into the box (same coordinate space as the box). */
  d: string
}

/**
 * Where an archipelago label goes, in base coordinates. The overlay draws it at a constant screen size:
 * `below` / `above` the island group (landscape), or inside the inset frame under the islands (portrait).
 */
export interface ArchipelagoLabel {
  x: number
  y: number
  placement: 'below' | 'above' | 'inset'
  /** Inset only: available width in base px; the overlay scales the label down to fit. */
  fitWidth?: number
}

export interface ArchipelagoMark {
  id: ArchipelagoId
  parent: ArchipelagoParent
  /** Base-coordinate bounds of the island group (landscape: true position; portrait: the inset box). */
  bounds: Bounds
  center: [number, number]
  /** Island outlines at their true position (landscape only; portrait draws them in `insets`). */
  d: string | null
  label: ArchipelagoLabel
}

export interface SeaLabel {
  x: number
  y: number
  /** Portrait: set vertically along the right margin, between the two insets. */
  vertical: boolean
}

export interface MapFrame {
  width: number
  height: number
  layout: MapLayout
  projection: GeoProjection
  path: GeoPath
  /** Provinces drawn in this layout (portrait: archipelago parts removed). */
  provinces: ProvinceFeature[]
  provincePaths: Map<string, string>
  /** National outline (coast + land border) of what this layout draws. */
  coastline: string
  archipelagos: ArchipelagoMark[]
  /** Portrait only: framed insets in the sea, part of the map composition (inside the camera group). */
  insets: InsetBox[]
  seaLabel: SeaLabel
  /** Base-coordinate bounds of the whole composition (country + archipelagos or insets). */
  fullBounds: Bounds
}

/** Base px reserved under the islands of an inset for its three-line label. */
const INSET_LABEL_SPACE = 40
const INSET_PAD = 7

const rectBounds = (r: Rect): Bounds => [
  [r.x, r.y],
  [r.x + r.w, r.y + r.h],
]

/** Fit island outlines into the upper part of an inset box (the label sits underneath). */
function fitInset(feature: ArchipelagoFeature, box: Rect): string {
  const inner: Bounds = [
    [box.x + INSET_PAD, box.y + INSET_PAD],
    [box.x + box.w - INSET_PAD, box.y + box.h - INSET_LABEL_SPACE],
  ]
  return geoPath(geoMercator().fitExtent(inner, feature))(feature) ?? ''
}

function landscapeArchipelagos(geo: GeoData, path: GeoPath): ArchipelagoMark[] {
  return geo.archipelagos.map((f) => {
    const bounds = path.bounds(f) as Bounds
    const center: [number, number] = [(bounds[0][0] + bounds[1][0]) / 2, (bounds[0][1] + bounds[1][1]) / 2]
    // Hoàng Sa: label under the group (open sea towards Đà Nẵng). Trường Sa: above it (open sea).
    const label: ArchipelagoLabel =
      f.id === 'hoang-sa'
        ? { x: center[0], y: bounds[1][1], placement: 'below' }
        : { x: center[0], y: bounds[0][1], placement: 'above' }
    return { id: f.id, parent: ARCHIPELAGO_PARENT[f.id], bounds, center, d: path(f) ?? '', label }
  })
}

/**
 * Portrait insets sit in the sea east of the coast, the convention on Vietnamese national maps:
 * Hoàng Sa beside the Gulf of Tonkin and the north-central coast, Trường Sa off the south-east coast.
 * Boxes are placed by projecting lon/lat, so they follow the coast at any aspect ratio.
 */
function portraitInsets(geo: GeoData, projection: GeoProjection, width: number, height: number, pad: number) {
  const right = width - pad * 0.5
  const xAt = (lon: number, lat: number) => (projection([lon, lat]) ?? [0, 0])[0]
  const yAt = (lat: number) => (projection([108, lat]) ?? [0, 0])[1]
  const minW = 84
  const box = (lon: number, latTop: number, latBottom: number): Rect => {
    const x0 = Math.min(xAt(lon, latTop), right - minW)
    const y0 = yAt(latTop)
    const y1 = Math.min(yAt(latBottom), height - pad * 0.5)
    return { x: x0, y: y0, w: right - x0, h: Math.max(y1 - y0, 96) }
  }
  const boxes: Record<ArchipelagoId, Rect> = {
    'hoang-sa': box(107.6, 19.8, 17.45),
    'truong-sa': box(107.7, 10.35, 7.9),
  }
  const insets: InsetBox[] = geo.archipelagos.map((f) => {
    const r = boxes[f.id]
    return { ...r, id: f.id, parent: ARCHIPELAGO_PARENT[f.id], d: fitInset(f, r) }
  })
  const marks: ArchipelagoMark[] = insets.map((b) => ({
    id: b.id,
    parent: b.parent,
    bounds: rectBounds(b),
    center: [b.x + b.w / 2, b.y + b.h / 2],
    d: null,
    label: {
      x: b.x + b.w / 2,
      y: b.y + b.h - INSET_LABEL_SPACE + 2,
      placement: 'inset',
      fitWidth: b.w - INSET_PAD * 2,
    },
  }))
  // Vertical sea label along the right margin, centred where the coast lies furthest from the edge.
  const [, sy] = projection([108, 15.2]) ?? [0, height * 0.5]
  const seaLabel: SeaLabel = { x: right - 6, y: sy, vertical: true }
  return { insets, marks, seaLabel }
}

/** One pure function per stage size: projection, every path string, archipelagos/insets and bounds. */
export function computeFrame(geo: GeoData, width: number, height: number): MapFrame {
  const layout: MapLayout = width >= height ? 'landscape' : 'portrait'
  const pad = Math.max(12, Math.min(width, height) * 0.05)
  const extent: Bounds = [
    [pad, pad],
    [width - pad, height - pad],
  ]
  const provinces = layout === 'landscape' ? geo.provinces : geo.mainland
  const fitTarget = layout === 'landscape' ? geo.country : geo.countryMainland
  const projection = geoMercator().fitExtent(extent, fitTarget)
  const path = geoPath(projection)

  const provincePaths = new Map(provinces.map((f) => [f.id, path(f) ?? '']))
  const coastline = path(fitTarget) ?? ''

  let archipelagos: ArchipelagoMark[]
  let insets: InsetBox[] = []
  let seaLabel: SeaLabel

  if (layout === 'landscape') {
    archipelagos = landscapeArchipelagos(geo, path)
    const [sx, sy] = projection([112.4, 13.4]) ?? [width * 0.75, height * 0.55]
    seaLabel = { x: sx, y: sy, vertical: false }
  } else {
    const p = portraitInsets(geo, projection, width, height, pad)
    archipelagos = p.marks
    insets = p.insets
    seaLabel = p.seaLabel
  }

  const countryBounds = path.bounds(fitTarget) as Bounds
  const fullBounds = unionBounds([countryBounds, ...archipelagos.map((a) => a.bounds)])

  return {
    width,
    height,
    layout,
    projection,
    path,
    provinces,
    provincePaths,
    coastline,
    archipelagos,
    insets,
    seaLabel,
    fullBounds,
  }
}

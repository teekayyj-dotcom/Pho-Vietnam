import { geoCentroid } from 'd3-geo'
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson'
import { feature, merge } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'

import archipelagosUrl from '@/assets/geo/archipelagos.topo.json?url'
import provincesUrl from '@/assets/geo/vn-34.topo.json?url'

import type { ArchipelagoId } from './archipelagos'

/** Province feature from vn-34.topo.json; `id` is the official 2025 province code. */
export type ProvinceFeature = Feature<Polygon | MultiPolygon, { slug: string; name: string; nameEn: string }> & {
  id: string
}
export type ArchipelagoFeature = Feature<Polygon | MultiPolygon, { parent: string }> & { id: ArchipelagoId }
type Land = Feature<MultiPolygon>

export interface GeoData {
  /** All 34 provinces, islands included (Hoàng Sa inside Đà Nẵng, Trường Sa inside Khánh Hòa). */
  provinces: ProvinceFeature[]
  /** Same provinces with the Hoàng Sa / Trường Sa parts removed: portrait layout, where they move to insets. */
  mainland: ProvinceFeature[]
  /** Higher-detail island groups. */
  archipelagos: ArchipelagoFeature[]
  /** Merged national outline (coastline + land border), with and without the archipelagos. */
  country: Land
  countryMainland: Land
  /** Province codes from north to south by mainland centroid latitude (keyboard order). */
  northToSouth: string[]
}

/** Parts east of this longitude are the offshore archipelagos (mainland and coastal islands end near 109.5°E). */
const ARCHIPELAGO_MIN_LON = 110.5

function isArchipelagoPart(poly: Position[][]): boolean {
  return poly[0].every(([lon]) => lon > ARCHIPELAGO_MIN_LON)
}

function withoutArchipelagos<F extends Feature<Polygon | MultiPolygon>>(f: F): F {
  if (f.geometry.type !== 'MultiPolygon') return f
  const coordinates = f.geometry.coordinates.filter((p) => !isArchipelagoPart(p))
  return { ...f, geometry: { type: 'MultiPolygon', coordinates } }
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`)
  return (await res.json()) as T
}

type ProvinceTopology = Topology<{ provinces: GeometryCollection }>
type ArchipelagoTopology = Topology<{ archipelagos: GeometryCollection }>

async function load(): Promise<GeoData> {
  const [provTopo, archTopo] = await Promise.all([
    fetchJson<ProvinceTopology>(provincesUrl),
    fetchJson<ArchipelagoTopology>(archipelagosUrl),
  ])
  const provinces = feature(provTopo, provTopo.objects.provinces).features.map((f) => ({
    ...f,
    id: String(f.id),
  })) as ProvinceFeature[]
  const archipelagos = feature(archTopo, archTopo.objects.archipelagos).features.map((f) => ({
    ...f,
    id: String(f.id),
  })) as ArchipelagoFeature[]

  // The territorial requirement as a runtime guard: never render a map without both archipelagos.
  if (
    provinces.length !== 34 ||
    !archipelagos.some((a) => a.id === 'hoang-sa') ||
    !archipelagos.some((a) => a.id === 'truong-sa')
  ) {
    throw new Error('Map data incomplete: expected 34 provinces plus Hoàng Sa and Trường Sa')
  }

  const country: Land = {
    type: 'Feature',
    properties: {},
    geometry: merge(provTopo, provTopo.objects.provinces.geometries as never),
  }
  const mainland = provinces.map(withoutArchipelagos)
  const northToSouth = mainland
    .map((f) => ({ code: f.id, lat: geoCentroid(f)[1] }))
    .sort((a, b) => b.lat - a.lat)
    .map((p) => p.code)

  return {
    provinces,
    mainland,
    archipelagos,
    country,
    countryMainland: withoutArchipelagos(country),
    northToSouth,
  }
}

let cache: Promise<GeoData> | null = null

/** Fetches and decodes the TopoJSON once (memoised promise, usable with React `use()`). */
export function loadGeo(): Promise<GeoData> {
  cache ??= load().catch((err: unknown) => {
    cache = null
    throw err
  })
  return cache
}

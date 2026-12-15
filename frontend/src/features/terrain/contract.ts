/**
 * Shared contract for the /dev/terrain prototype (tilted 3D relief map with contour lines, brand colours).
 * Three parts are built against this file and nothing else:
 *   - data:     scripts/build-terrain.mjs → src/assets/geo/vn-height.png + vn-height.json (HeightmapMeta)
 *   - scene:    src/features/terrain/TerrainScene.tsx (three.js) implementing TerrainSceneApi
 *   - page/HUD: src/pages/dev/TerrainDevPage.tsx + src/features/terrain/hud/* driving the scene
 * Change it only by agreement; every part imports these names.
 *
 * World space (three.js): 1 unit = 1 km. Origin at WORLD_ORIGIN. +x = east, -z = north, +y = up.
 * Longitude / latitude map linearly (equirectangular around ORIGIN_LAT), which is exactly how the
 * heightmap pixels are laid out, so lon/lat ↔ world ↔ heightmap UV are all linear.
 *
 * Territory rule: coastline, land mask and province lines come ONLY from loadGeo()
 * (vn-34.topo.json + archipelagos.topo.json, Hoàng Sa and Trường Sa included). The DEM supplies heights only.
 */

import type { DishId } from '@/content/dishes'

export const WORLD_ORIGIN = { lon: 106, lat: 16 } as const
export const KM_PER_DEG_LAT = 110.57
export const KM_PER_DEG_LON = 111.32 * Math.cos((WORLD_ORIGIN.lat * Math.PI) / 180) // ≈ 107.0

/** lon/lat → world [x, z] in km (north is -z). */
export function lonLatToWorld(lon: number, lat: number): [x: number, z: number] {
  return [(lon - WORLD_ORIGIN.lon) * KM_PER_DEG_LON, -(lat - WORLD_ORIGIN.lat) * KM_PER_DEG_LAT]
}

/** world [x, z] in km → lon/lat. */
export function worldToLonLat(x: number, z: number): [lon: number, lat: number] {
  return [WORLD_ORIGIN.lon + x / KM_PER_DEG_LON, WORLD_ORIGIN.lat - z / KM_PER_DEG_LAT]
}

/** Area covered by the heightmap (mainland + Hoàng Sa + Trường Sa). */
export const HEIGHTMAP_BBOX = { west: 102.0, east: 118.5, south: 5.5, north: 23.6 } as const
/** Degrees per heightmap pixel, both axes. → width 1320, height 1448. */
export const HEIGHTMAP_DEG_PER_PX = 0.0125

/**
 * vn-height.json. Pixel (col, row) centre = lon west + (col + 0.5) * degPerPx, lat north - (row + 0.5) * degPerPx.
 * Encoding 'rg16': metres = R * 256 + G - 32768 (B = 0, A = 255). Sea / no-data stored as 0 m.
 * The PNG carries no gAMA / iCCP / sRGB chunk, so browsers hand over the raw bytes.
 */
export interface HeightmapMeta {
  west: number
  east: number
  south: number
  north: number
  width: number
  height: number
  degPerPx: number
  encoding: 'rg16'
  /** Highest value in the file, metres (≈ 3100+ at Fansipan). */
  maxElevation: number
  source: string
}

/** Decode one RGBA pixel of vn-height.png to metres. */
export const decodeHeight = (r: number, g: number) => r * 256 + g - 32768

/** Brand tokens (src/index.css) as used by the terrain look. */
export const TERRAIN_PALETTE = {
  /** Page / fog background: ink → teal-night radial. */
  bgInner: '#104c59', // teal-night
  bgOuter: '#0b3540', // ink
  /** Contours and relief strokes. */
  contour: '#f1e6c0', // gold-pale
  contourPeak: '#ddc681', // gold
  /** Land body (very dark, slightly lifted from the sea). */
  land: '#0d535f', // teal-deep
  /** Coastline glow. */
  coast: '#fffdf8', // steam
  /** Province borders (faint). */
  border: '#cfe5e2', // teal-wash
  /** Markers: rings + light beams. */
  marker: '#a32355', // plum
  markerCore: '#d5a559', // sand-gold
  /** HUD text. */
  text: '#fffdf8', // steam
  textMuted: '#cfe5e2', // teal-wash
} as const

export interface TerrainStop {
  id: string
  /** Display name (prototype: hard-coded, not i18n). */
  name: string
  /** Marker position: the dish anchor from src/content/dishes.ts (approximate locality, not survey data). */
  lon: number
  lat: number
  /** Official 2025 province code (= vn-34 TopoJSON feature id), highlighted while the stop is active. */
  provinceCode: string
  /** Dishes told at this stop, in order (ids from src/content/dishes.ts; text from content/locales). */
  dishIds: readonly DishId[]
}

/**
 * Journey stops, north → south (client brief 2026-12-14).
 * Vùng núi phía Bắc = Tráng Kìm, xã Đông Hà, huyện Quản Bạ, former Hà Giang province, since 1 July 2025 part of
 * Tuyên Quang (08): phở tráng tay. Hà Nội keeps ONE camera for all four dishes (no zooming into wards).
 */
export const TERRAIN_STOPS: readonly TerrainStop[] = [
  {
    id: 'vung-nui-phia-bac',
    name: 'Vùng núi phía Bắc',
    lon: 105.0,
    lat: 23.06,
    provinceCode: '08',
    dishIds: ['pho-trang-kim'],
  },
  {
    id: 'ha-noi',
    name: 'Hà Nội',
    lon: 105.852,
    lat: 21.028,
    provinceCode: '01',
    dishIds: ['pho-ha-noi', 'pho-xao', 'pho-cuon-truc-bach', 'pho-ga'],
  },
  { id: 'nam-dinh', name: 'Nam Định', lon: 106.17, lat: 20.42, provinceCode: '37', dishIds: ['pho-nam-dinh'] },
  { id: 'sai-gon', name: 'Sài Gòn', lon: 106.7, lat: 10.78, provinceCode: '79', dishIds: ['pho-sai-gon'] },
]

/** One tour beat = one dish at one stop. Beats of the same stop share the stop's camera. */
export interface TerrainBeat {
  stopId: string
  dishId: DishId
  /** 0-based index of the dish inside its stop. */
  dishIndex: number
}

export const TERRAIN_BEATS: readonly TerrainBeat[] = TERRAIN_STOPS.flatMap((s) =>
  s.dishIds.map((dishId, dishIndex) => ({ stopId: s.id, dishId, dishIndex })),
)

/**
 * Camera, described by what it looks at. Orbit around the ground point (lon, lat):
 * distance = km from that point to the camera, pitch = degrees from straight down (0 = top-down, 60 = tilted
 * like the reference), heading = compass degrees the camera looks toward (0 = looking north, north is "up/far").
 */
export interface TerrainCameraState {
  lon: number
  lat: number
  distance: number
  pitch: number
  heading: number
}

export const DEFAULT_CAMERA: TerrainCameraState = { lon: 106.0, lat: 20.2, distance: 900, pitch: 52, heading: 0 }

export interface TerrainParams {
  /** Vertical exaggeration of real elevation. */
  exaggeration: number
  /** Metres between contour lines. */
  contourInterval: number
  /** 0–1. */
  contourOpacity: number
  /** Province borders on / off. */
  showProvinces: boolean
  /** Bloom strength, 0 = off (no post-processing). Ignored on the 'low' quality tier. */
  bloom: number
}

export const DEFAULT_PARAMS: TerrainParams = {
  exaggeration: 7,
  contourInterval: 200,
  contourOpacity: 0.55,
  showProvinces: true,
  // Ink-wash look: no glow, and no post-processing at all (the composer only loads when this is raised by hand).
  bloom: 0,
}

export interface ScreenPoint {
  /** CSS px relative to the scene's canvas. */
  x: number
  y: number
  /** In front of the camera and inside the canvas. */
  visible: boolean
}

/** Imperative API the scene hands to its parent via onReady. All calls are cheap; the scene renders on its own loop. */
export interface TerrainSceneApi {
  /** Set the camera immediately (the page tweens by calling this every frame). */
  setCamera(state: TerrainCameraState): void
  getCamera(): TerrainCameraState
  setParams(params: Partial<TerrainParams>): void
  /** Highlight one stop's marker (larger ink drop, taller steam wisp); null = all equal. */
  setActiveStop(id: string | null): void
  /** Softly light up these provinces (fill tint + brighter outline), fading in/out over ~0.8 s; [] = none. */
  setHighlightProvinces(codes: readonly string[]): void
  /**
   * Run `cb` right after every rendered frame (same tick as the camera update and the render), so HUD elements
   * that follow the map never lag a frame behind it. Returns an unsubscribe function.
   */
  onFrame(cb: () => void): () => void
  /** Project a ground point (elevation from the heightmap unless given, metres) to canvas px. Valid after onReady. */
  project(lon: number, lat: number, elevationM?: number): ScreenPoint
}

export interface TerrainSceneProps {
  /** Called once with the API when the scene has drawn its first frame, and with null on unmount. */
  onReady: (api: TerrainSceneApi | null) => void
  initialCamera?: TerrainCameraState
  initialParams?: Partial<TerrainParams>
  className?: string
}

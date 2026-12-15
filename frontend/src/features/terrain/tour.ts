import { gsap } from '@/lib/gsap'
import { prefersReducedMotion } from '@/lib/motion'

import type { DishId } from '@/content/dishes'

import {
  KM_PER_DEG_LAT,
  KM_PER_DEG_LON,
  lonLatToWorld,
  type TerrainBeat,
  type TerrainCameraState,
  type TerrainSceneApi,
  type TerrainStop,
  TERRAIN_BEATS,
  TERRAIN_STOPS,
  WORLD_ORIGIN,
} from './contract'

/*
 * Camera tour of the /dev/terrain prototype: the overview of the whole country (Hoàng Sa and Trường Sa included),
 * then one step per dish (TERRAIN_BEATS), with one framed camera per stop shared by its dishes; a GSAP flight between two camera states that drives
 * api.setCamera every tick, and the great-circle helpers the HUD reads (distance, bearing, heading words).
 */

/* ------------------------------------------------------------------ geo helpers */

const EARTH_RADIUS_KM = 6371.0088
const rad = (d: number) => (d * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

interface LonLat {
  lon: number
  lat: number
}

/** Great-circle distance (haversine), km. */
export function haversineKm(a: LonLat, b: LonLat): number {
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Initial great-circle bearing from a to b, compass degrees 0–360 (0 = north, 90 = east). */
export function bearingDeg(a: LonLat, b: LonLat): number {
  const φ1 = rad(a.lat)
  const φ2 = rad(b.lat)
  const Δλ = rad(b.lon - a.lon)
  const y = Math.sin(Δλ) * Math.cos(φ2)
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ)
  return (deg(Math.atan2(y, x)) + 360) % 360
}

const COMPASS_WORDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] as const
export type CompassWord = (typeof COMPASS_WORDS)[number]

/** Eight-point compass word for a bearing ("south", "south-east", …). */
export function compassWord(bearing: number): CompassWord {
  return COMPASS_WORDS[Math.round((((bearing % 360) + 360) % 360) / 45) % 8]
}

/** "n 16.46°" (two decimals) or, with `decimals: 0`, "n16°" like the tick column. */
export function formatLat(lat: number, decimals = 2): string {
  const hemi = lat >= 0 ? 'n' : 's'
  const v = Math.abs(lat).toFixed(decimals)
  return decimals === 0 ? `${hemi}${v}°` : `${hemi} ${v}°`
}

/** Distance of every leg between STOPS: LEG_KM[i] = stop i-1 → stop i (LEG_KM[0] = 0, the departure). */
export const LEG_KM: readonly number[] = TERRAIN_STOPS.map((s, i) => (i === 0 ? 0 : haversineKm(TERRAIN_STOPS[i - 1], s)))

/** Sum of all legs (first stop → last stop, through every stop). */
export const JOURNEY_KM = LEG_KM.reduce((a, b) => a + b, 0)

/* ------------------------------------------------------------------ framed cameras */

/** Whole country, archipelagos included: the tour's step 0. */
export const OVERVIEW_CAMERA: TerrainCameraState = { lon: 108.6, lat: 14.5, distance: 2950, pitch: 34, heading: 0 }

/** Vertical field of view of the scene camera (TerrainScene.tsx and the mock), degrees. */
const FOV_DEG = 32
/** Design aspect the static TOUR_STEPS cameras are framed for; the page reframes for the real viewport. */
const DESIGN_ASPECT = 16 / 10
/**
 * Where the stop lands across the screen, 0 = left edge, 1 = right edge. The dish panel takes the left third,
 * so the stop sits right of centre in the free space between the panel and the latitude column.
 */
export const STOP_SCREEN_X = 0.62
/** Where the stop lands down the screen, 0 = top: a little below centre, so its light beam stays clear of the readout. */
export const STOP_SCREEN_Y = 0.57

/**
 * One camera per stop, keyed by stop id: what it looks at is the stop, tilted 50–56°, with the distance and
 * heading chosen for that landscape. The target is then slid west along the screen's horizontal (see stopCamera)
 * so the stop lands at STOP_SCREEN_X. All dishes of a stop share this camera.
 */
const STOP_FRAMING: Record<
  string,
  Omit<TerrainCameraState, 'lon' | 'lat'> & { dLon?: number; dLat?: number; screenY?: number }
> = {
  // Every stop looks north (heading 0): flights never turn the map, which read as swaying (2026-12-15).
  // Hà Giang karst: Tráng Kìm sits on the border, so the stop is placed higher and the camera steeper, keeping the
  // empty land beyond the border out of the top of the frame.
  'vung-nui-phia-bac': { distance: 340, pitch: 57, heading: 0, screenY: 0.47 },
  // One wide shot over the delta for all four Hà Nội dishes: never zooms into the city.
  'ha-noi': { distance: 470, pitch: 53, heading: 0 },
  'nam-dinh': { distance: 360, pitch: 52, heading: 0 },
  // The Mekong plain opens up.
  'sai-gon': { distance: 600, pitch: 53, heading: 0 },
}

/**
 * Camera framing a stop with the stop at (STOP_SCREEN_X, STOP_SCREEN_Y) of the screen. Sliding the orbit target
 * along the camera's own horizontal axis is a pure screen translation, so that offset is exact at the target's depth:
 * (x - 0.5) · 2 · tan(vFov / 2) · aspect · distance. Sliding it forward along the ground moves the stop down the
 * screen by about cos(pitch) of the slide (first order, ample for a few per cent of the height).
 */
export function stopCamera(stop: TerrainStop, aspect = DESIGN_ASPECT, screenX = STOP_SCREEN_X): TerrainCameraState {
  const f = STOP_FRAMING[stop.id] ?? { distance: 500, pitch: 52, heading: 0 }
  const halfH = Math.tan(rad(FOV_DEG / 2)) * f.distance
  const sideKm = (screenX - 0.5) * 2 * halfH * aspect
  const fwdKm = (((f.screenY ?? STOP_SCREEN_Y) - 0.5) * 2 * halfH) / Math.cos(rad(f.pitch))
  // On the ground for this heading, world x / z (z = south): screen-right = (cos h, sin h), forward = (sin h, -cos h).
  const h = rad(f.heading)
  const dx = -sideKm * Math.cos(h) + fwdKm * Math.sin(h)
  const dz = -sideKm * Math.sin(h) - fwdKm * Math.cos(h)
  return {
    lon: stop.lon + (f.dLon ?? 0) + dx / KM_PER_DEG_LON,
    lat: stop.lat + (f.dLat ?? 0) - dz / KM_PER_DEG_LAT,
    distance: f.distance,
    pitch: f.pitch,
    heading: f.heading,
  }
}

/**
 * The tour: step 0 = overview, then one step per TERRAIN_BEATS entry (one dish at one stop). Every beat of a stop
 * uses the stop's camera, so moving between the dishes of Hà Nội does not fly or zoom.
 */
export interface TourStep {
  /** null for the overview. */
  stop: TerrainStop | null
  /** Index in TERRAIN_STOPS, -1 for the overview. */
  stopIndex: number
  /** null for the overview. */
  beat: TerrainBeat | null
  /** Index in TERRAIN_BEATS, -1 for the overview. */
  beatIndex: number
  /** Camera at the design aspect; use stepCamera() for the live viewport. */
  camera: TerrainCameraState
}

export const TOUR_STEPS: readonly TourStep[] = [
  { stop: null, stopIndex: -1, beat: null, beatIndex: -1, camera: OVERVIEW_CAMERA },
  ...TERRAIN_BEATS.map((beat, beatIndex) => {
    const stopIndex = TERRAIN_STOPS.findIndex((s) => s.id === beat.stopId)
    const stop = TERRAIN_STOPS[stopIndex]
    return { stop, stopIndex, beat, beatIndex, camera: stopCamera(stop) }
  }),
]

/**
 * The step's camera framed for a viewport of this aspect (width / height), the stop `screenX` across it (default
 * STOP_SCREEN_X: right of centre, for a full-width map with the panel over its left third).
 */
export function stepCamera(step: TourStep, aspect = DESIGN_ASPECT, screenX = STOP_SCREEN_X): TerrainCameraState {
  return step.stop ? stopCamera(step.stop, aspect, screenX) : OVERVIEW_CAMERA
}

/** Tour step index for a stop id (its first dish), a dish id, or 'overview'; -1 when unknown. */
export function findStep(query: { stop?: string | null; beat?: string | null }): number {
  if (query.beat) {
    const i = TOUR_STEPS.findIndex((s) => s.beat?.dishId === query.beat)
    if (i >= 0) return i
  }
  if (query.stop === 'overview') return 0
  if (query.stop) return TOUR_STEPS.findIndex((s) => s.stop?.id === query.stop)
  return -1
}

/**
 * Dishes the client presents as born from another dish of the same stop (brief 2026-12-14: phở xào and phở cuốn
 * come out of phở bò Hà Nội). The readout writes them "Phở bò → Phở xào".
 */
export const DISH_ORIGIN: Partial<Record<DishId, DishId>> = {
  'pho-xao': 'pho-ha-noi',
  'pho-cuon-truc-bach': 'pho-ha-noi',
}

/* ------------------------------------------------------------------ flight */

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** Shortest signed turn from a to b, degrees in (-180, 180]. */
const angleDelta = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180

/**
 * Smooth zoom-and-pan path (van Wijk & Nuij 2003, the same maths as d3.interpolateZoom), in world km, with the
 * visible ground width as the zoom measure. Unlike lerping position and zoom separately, the screen-space speed stays
 * constant along the whole flight, and long hops rise just enough to keep both ends in view, so nothing lurches.
 * RHO < √2 trades a little of the optimal rise for a calmer one.
 */
const RHO = 1.2
const VIEW_WIDTH_PER_KM = 2 * Math.tan(rad(FOV_DEG / 2)) * DESIGN_ASPECT

/** Returns [x, z, w] in a scratch array that is reused by every call (copy it out before the next call). */
interface ZoomPath {
  (t: number): Float64Array
}
const zoomOut = new Float64Array(3)
const setZoom = (x: number, z: number, w: number) => {
  zoomOut[0] = x
  zoomOut[1] = z
  zoomOut[2] = w
  return zoomOut
}

function zoomPath(x0: number, z0: number, w0: number, x1: number, z1: number, w1: number): ZoomPath {
  const dx = x1 - x0
  const dz = z1 - z0
  const d2 = dx * dx + dz * dz
  const rho2 = RHO * RHO
  if (d2 < 1e-6) {
    const S = Math.log(w1 / w0) / RHO
    return (t) => setZoom(x0 + t * dx, z0 + t * dz, w0 * Math.exp(RHO * t * S))
  }
  const d1 = Math.sqrt(d2)
  const b0 = (w1 * w1 - w0 * w0 + rho2 * rho2 * d2) / (2 * w0 * rho2 * d1)
  const b1 = (w1 * w1 - w0 * w0 - rho2 * rho2 * d2) / (2 * w1 * rho2 * d1)
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0)
  const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1)
  const S = (r1 - r0) / RHO
  const coshR0 = Math.cosh(r0)
  return (t) => {
    const s = t * S
    const u = (w0 / (rho2 * d1)) * (coshR0 * Math.tanh(RHO * s + r0) - Math.sinh(r0))
    return setZoom(x0 + u * dx, z0 + u * dz, (w0 * coshR0) / Math.cosh(RHO * s + r0))
  }
}

/** A flight between two camera states, built once: call it with t ∈ [0, 1], optionally writing into `out`. */
export interface CameraPath {
  (t: number, out?: TerrainCameraState): TerrainCameraState
}

/**
 * Path between two states: ground point and distance along the smooth zoom path, pitch linear, heading along the
 * shortest turn. Build it once per flight; evaluating it with `out` allocates nothing.
 */
export function cameraPath(from: TerrainCameraState, to: TerrainCameraState): CameraPath {
  const [x0, z0] = lonLatToWorld(from.lon, from.lat)
  const [x1, z1] = lonLatToWorld(to.lon, to.lat)
  const path = zoomPath(x0, z0, from.distance * VIEW_WIDTH_PER_KM, x1, z1, to.distance * VIEW_WIDTH_PER_KM)
  const turn = angleDelta(from.heading, to.heading)
  const { pitch: p0, heading: h0 } = from
  const p1 = to.pitch
  return (t, out = { lon: 0, lat: 0, distance: 0, pitch: 0, heading: 0 }) => {
    const p = path(t)
    const x = p[0]
    const z = p[1]
    const w = p[2]
    out.lon = WORLD_ORIGIN.lon + x / KM_PER_DEG_LON
    out.lat = WORLD_ORIGIN.lat - z / KM_PER_DEG_LAT
    out.pitch = lerp(p0, p1, t)
    out.heading = h0 + turn * t
    out.distance = w / VIEW_WIDTH_PER_KM
    return out
  }
}

/**
 * Camera state at t ∈ [0, 1] between two states (see cameraPath; prefer that for a whole flight).
 * (`_lift` is kept for callers; the zoom path does the rising itself.)
 */
export function interpolateCamera(
  from: TerrainCameraState,
  to: TerrainCameraState,
  t: number,
  _lift = 0,
): TerrainCameraState {
  return cameraPath(from, to)(t)
}

/**
 * Flight time in seconds for a hop of `km` along the ground: short hops ≈ 3.2 s, Hà Nội → Sài Gòn ≈ 5.4 s.
 * Unhurried on purpose (calm, cinematic): the zoom path keeps the screen speed even, the ease settles each end.
 */
export function flightDuration(km: number): number {
  return 3.2 + Math.min(2.2, km / 520)
}

/** Flight ease: a gentle S (sine in-out has the lowest peak speed of the usual in-outs: ≈ 1.57× the mean). */
export const FLIGHT_EASE = 'sine.inOut'

export interface FlyOptions {
  /** Seconds; default from the ground distance (flightDuration). */
  duration?: number
  /** Progress 0–1 (eased), every tick. */
  onUpdate?: (progress: number) => void
  onComplete?: () => void
}

/**
 * Fly the scene camera from where it is now to `to`. Returns the tween (kill it to interrupt; a new flight
 * started mid-way simply starts from the current camera). With reduced motion the camera jumps and null is returned.
 */
export function flyCamera(api: TerrainSceneApi, to: TerrainCameraState, opts: FlyOptions = {}): gsap.core.Tween | null {
  const from = api.getCamera()
  const km = haversineKm(from, to)
  if (prefersReducedMotion()) {
    api.setCamera(to)
    opts.onUpdate?.(1)
    opts.onComplete?.()
    return null
  }
  const state = { t: 0 }
  const path = cameraPath(from, to)
  const cur: TerrainCameraState = { ...from }
  return gsap.to(state, {
    t: 1,
    duration: opts.duration ?? flightDuration(km),
    ease: FLIGHT_EASE,
    onUpdate: () => {
      api.setCamera(path(state.t, cur))
      opts.onUpdate?.(state.t)
    },
    onComplete: () => {
      api.setCamera(to)
      opts.onComplete?.()
    },
  })
}

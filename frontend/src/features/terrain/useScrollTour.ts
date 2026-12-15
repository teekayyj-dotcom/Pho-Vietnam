import type Lenis from 'lenis'
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'

import { gsap, ScrollTrigger } from '@/lib/gsap'
import { MOTION_QUERIES } from '@/lib/motion'
import { getLenis } from '@/lib/scroll'

import { DEFAULT_PARAMS, type TerrainCameraState, type TerrainSceneApi } from './contract'
import {
  type CameraPath,
  cameraPath,
  flightDuration,
  haversineKm,
  STOP_SCREEN_X,
  stepCamera,
  TOUR_STEPS,
  type TourStep,
} from './tour'

/*
 * Scroll-scrubbed tour for the home page (client feedback 2026-12-15: "reveal gradually as you scroll; fast
 * trackpad flicks skip dishes").
 *
 * The section's scroll is cut into one equal slice per tour step. Within a slice:
 *   [0, FLY)   the camera flies from the previous stop to this one (only when the stop changes),
 *   IN0..IN1   this step's words fade in, rising a little,
 *   REST       where a wheel flick comes to rest,
 *   OUT0..1    the words fade out before the next step takes over.
 * Everything follows one smoothed progress (`cam`), not the raw scroll, so the camera and the words stay together:
 * `cam` chases the scroll with a short time constant, and while a flight is under way it may not move faster than
 * that flight's calm duration (flightDuration), so a fast scroll never whips the map across the country.
 *
 * Wheel / trackpad (via Lenis): one gesture moves at most to the next rest point, then stops. A trackpad's momentum
 * tail is part of the gesture, so a flick can no longer fly past a dish. Touch scrolling is native and untouched.
 *
 * Reduced motion: no scrubbing; the camera cuts to each step's framing and the words simply show.
 */

const N = TOUR_STEPS.length
/** Slice fraction the camera flight takes, from the start of a step. */
const FLY = 0.5
/** Where a step comes to rest (slice fraction): a wheel gesture stops here, one step at most. */
const REST = 0.72
/** Words fade in over [IN0, IN1] after a flight, [IN0_STILL, IN1_STILL] when the camera stays; out over [OUT0, 1]. */
const IN0 = 0.3
const IN1 = 0.55
const IN0_STILL = 0.06
const IN1_STILL = 0.3
const OUT0 = 0.86
/** Where the stop lands across the screen: right of centre, clear of the dish panel on the left. */
const SCREEN_X = STOP_SCREEN_X
/** Smoothing time constant of `cam` (s), and its top speed outside flights (slices per second). */
const TAU = 0.2
const FAST = 2.4
/** Gap (in slices) beyond which `cam` cuts ahead instead of flying every hop (anchor jump, scrollbar drag). */
const CUT = 1.35
/**
 * A new wheel gesture: a change of direction, a fresh push (the delta jumps up), a pause longer than
 * GESTURE_GAP_MS that is not a momentum tail, or any pause longer than TAIL_GAP_MS. A trackpad's momentum tail has
 * strictly shrinking deltas, so a busy main thread that delivers it in clumps does not split it into new gestures;
 * mouse-wheel notches (equal deltas) still count one by one.
 */
const GESTURE_GAP_MS = 170
const TAIL_GAP_MS = 450
/** How much words rise as they fade in (px). */
const RISE = 14

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const sineInOut = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t)
/** Whether entering step k flies the camera (a different stop from the step before). */
const flies = (k: number) => k > 0 && TOUR_STEPS[k].stop !== TOUR_STEPS[k - 1].stop

function markStep(a: TerrainSceneApi, s: TourStep) {
  a.setActiveStop(s.stop?.id ?? null)
  a.setHighlightProvinces(s.stop ? [s.stop.provinceCode] : [])
}

const FULL = { readout: 1, panel: 1 }

/** Visibility 0..1 of the readout (per stop) and the dish panel (per dish) at progress `c`. */
function visibility(c: number): { readout: number; panel: number } {
  const k = Math.min(N - 1, Math.floor(c))
  const u = c - k
  const fadeIn = flies(k) ? smoothstep(IN0, IN1, u) : smoothstep(IN0_STILL, IN1_STILL, u)
  const panelOut = k < N - 1 ? 1 - smoothstep(OUT0, 1, u) : 1
  // The readout belongs to the stop: it only fades where the camera flies (the overview shows from the start).
  const readoutIn = flies(k) ? fadeIn : 1
  const readoutOut = k < N - 1 && flies(k + 1) ? 1 - smoothstep(OUT0, 1, u) : 1
  return { readout: readoutIn * readoutOut, panel: fadeIn * panelOut }
}

function writeVis(el: HTMLElement | null, v: number, last: { v: number }) {
  if (!el) return
  const r = Math.round(v * 1000) / 1000
  if (r === last.v) return
  last.v = r
  el.style.opacity = String(r)
  el.style.transform = r >= 1 ? '' : `translate3d(0, ${((1 - r) * RISE).toFixed(2)}px, 0)`
  el.style.visibility = r <= 0.001 ? 'hidden' : ''
}

export interface ScrollTourRefs {
  /** The tall section that is scrolled through. */
  section: RefObject<HTMLElement | null>
  /** The element the scene's canvas fills: its aspect frames the cameras. */
  map: RefObject<HTMLElement | null>
  /** Faded with the stop (stays across the dishes of one stop). */
  readout: RefObject<HTMLElement | null>
  /** Faded with each dish. */
  panel: RefObject<HTMLElement | null>
}

export interface ScrollTour {
  stepIndex: number
  step: TourStep
  api: TerrainSceneApi | null
  /** Pass to <TerrainScene onReady>. */
  onReady: (api: TerrainSceneApi | null) => void
  /** Pass to <TerrainScene initialCamera>. */
  initialCamera: TerrainCameraState
}

export function useScrollTour({ section, map, readout, panel }: ScrollTourRefs): ScrollTour {
  const [stepIndex, setStepIndex] = useState(0)
  const [api, setApi] = useState<TerrainSceneApi | null>(null)
  const [initialCamera] = useState(() => stepCamera(TOUR_STEPS[0], 1.2, SCREEN_X))

  const apiRef = useRef<TerrainSceneApi | null>(null)

  // Everything the per-frame loop needs, in one mutable bag (no React renders per frame).
  const live = useRef({
    st: null as ScrollTrigger | null,
    cam: 0,
    seg: 0,
    /** Cameras and flight paths for the current map aspect. */
    cams: [] as TerrainCameraState[],
    paths: [] as (CameraPath | null)[],
    /** Flight duration (s) into each step; 0 when the camera stays. */
    dur: [] as number[],
    pose: { lon: 0, lat: 0, distance: 0, pitch: 0, heading: 0 } as TerrainCameraState,
    dirty: true,
    readoutVis: { v: -1 },
    panelVis: { v: -1 },
  })

  const reframe = useCallback(() => {
    const el = map.current
    const aspect = el && el.clientHeight > 0 ? el.clientWidth / el.clientHeight : 1.2
    const L = live.current
    L.cams = TOUR_STEPS.map((s) => stepCamera(s, aspect, SCREEN_X))
    L.paths = TOUR_STEPS.map((_, k) => (flies(k) ? cameraPath(L.cams[k - 1], L.cams[k]) : null))
    L.dur = TOUR_STEPS.map((_, k) => (flies(k) ? flightDuration(haversineKm(L.cams[k - 1], L.cams[k])) : 0))
    L.dirty = true
  }, [map])

  const onReady = useCallback((a: TerrainSceneApi | null) => {
    apiRef.current = a
    setApi(a)
    if (!a) return
    a.setParams(DEFAULT_PARAMS)
    markStep(a, TOUR_STEPS[live.current.seg])
    live.current.dirty = true
  }, [])

  // Cameras follow the map area's shape.
  useEffect(() => {
    reframe()
    const el = map.current
    if (!el) return
    const ro = new ResizeObserver(reframe)
    ro.observe(el)
    return () => ro.disconnect()
  }, [map, reframe])

  // Scroll position → smoothed progress → camera, marker, words.
  useEffect(() => {
    const el = section.current
    if (!el) return
    const L = live.current
    const st = ScrollTrigger.create({ trigger: el, start: 'top top', end: 'bottom bottom' })
    // One MediaQueryList, read every frame (matchMedia itself is costly to call per frame on slow phones).
    const reduce = window.matchMedia(MOTION_QUERIES.reduce)
    L.st = st

    const frame = (_time: number, deltaMs: number) => {
      const target = Math.min(N - 1e-4, Math.max(0, st.progress * N))
      const before = L.cam
      if (reduce.matches) {
        // No scrubbing: cut to the step, words fully shown.
        L.cam = Math.floor(target) + REST
      } else {
        const dt = Math.min(0.1, Math.max(0, deltaMs / 1000))
        const gap = target - L.cam
        if (Math.abs(gap) > CUT) L.cam = target - Math.sign(gap)
        else if (Math.abs(gap) > 1e-5) {
          const k = Math.floor(L.cam)
          const inFlight = L.cam - k < FLY && L.dur[k] > 0
          const rate = inFlight ? FLY / (L.dur[k] * 0.85) : FAST
          const want = gap * (1 - Math.exp(-dt / TAU))
          const max = rate * dt
          L.cam += Math.max(-max, Math.min(max, want))
        } else L.cam = target
      }

      const c = L.cam
      const k = Math.min(N - 1, Math.floor(c))
      const u = c - k
      if (k !== L.seg) {
        L.seg = k
        setStepIndex(k)
        const a = apiRef.current
        if (a) markStep(a, TOUR_STEPS[k])
      }

      const a = apiRef.current
      if (a && L.cams.length && (L.dirty || c !== before)) {
        L.dirty = false
        const path = L.paths[k]
        a.setCamera(path && u < FLY ? path(sineInOut(u / FLY), L.pose) : L.cams[k])
      }

      const vis = reduce.matches ? FULL : visibility(c)
      writeVis(readout.current, vis.readout, L.readoutVis)
      writeVis(panel.current, vis.panel, L.panelVis)
    }
    gsap.ticker.add(frame)
    return () => {
      gsap.ticker.remove(frame)
      st.kill()
      L.st = null
    }
  }, [section, readout, panel])

  // Wheel guard: one gesture moves at most to the next rest point (installed on Lenis once it exists).
  useEffect(() => {
    const L = live.current
    const g = { last: 0, lastAbs: 0, dir: 0, bound: Number.NaN, held: false }
    const reduce = window.matchMedia(MOTION_QUERIES.reduce)
    let host: Lenis | null = null
    let prev: ((data: Parameters<NonNullable<Lenis['options']['virtualScroll']>>[0]) => boolean) | undefined

    const restBound = (pos: number, dir: number): number => {
      const st = L.st
      if (!st) return Number.NaN
      const len = st.end - st.start
      const vh = window.innerHeight
      if (len <= 0 || pos < st.start - vh * 1.2 || pos > st.end + vh * 1.2) return Number.NaN
      if (dir > 0) {
        for (let k = 0; k < N; k++) {
          const y = st.start + ((k + REST) / N) * len
          if (y > pos + 2) return y
        }
      } else {
        for (let k = N - 1; k >= 0; k--) {
          const y = st.start + ((k + REST) / N) * len
          if (y < pos - 2) return y
        }
      }
      return Number.NaN
    }

    const guard: NonNullable<Lenis['options']['virtualScroll']> = (data) => {
      if (prev && prev(data) === false) return false
      const e = data.event
      const lenis = host
      // Held Lenis (a page over this one, e.g. the dish page): its own scroll is not ours to guard.
      if (!lenis || lenis.isStopped || !e.type.includes('wheel') || !data.deltaY || reduce.matches) return true
      // When the event was made, not when this busy thread got to it.
      const now = e.timeStamp || performance.now()
      const dir = Math.sign(data.deltaY)
      const abs = Math.abs(data.deltaY)
      const gap = now - g.last
      const decaying = abs < g.lastAbs || abs <= 3
      const fresh =
        dir !== g.dir ||
        gap > TAIL_GAP_MS ||
        (abs > g.lastAbs * 1.6 && abs > 10) ||
        (gap > GESTURE_GAP_MS && !decaying)
      g.last = now
      g.lastAbs = abs
      if (fresh) {
        g.dir = dir
        g.held = false
        g.bound = restBound(lenis.targetScroll, dir)
      }
      if (!Number.isFinite(g.bound)) return true
      const next = lenis.targetScroll + data.deltaY
      if (dir > 0 ? next < g.bound : next > g.bound) return true
      if (e.cancelable) e.preventDefault()
      if (!g.held) {
        g.held = true
        lenis.scrollTo(g.bound)
      }
      return false
    }

    const install = () => {
      const lenis = getLenis()
      if (lenis === host) return
      if (host && host.options.virtualScroll === guard) host.options.virtualScroll = prev
      host = lenis
      if (lenis) {
        prev = lenis.options.virtualScroll
        lenis.options.virtualScroll = guard
      }
    }
    // Lenis is created by the page after this mounts (parent effects run later), and may be recreated when the
    // reduced-motion preference changes: check once a frame (a pointer compare).
    gsap.ticker.add(install)
    return () => {
      gsap.ticker.remove(install)
      if (host && host.options.virtualScroll === guard) host.options.virtualScroll = prev
      host = null
    }
  }, [])

  return { stepIndex, step: TOUR_STEPS[stepIndex], api, onReady, initialCamera }
}

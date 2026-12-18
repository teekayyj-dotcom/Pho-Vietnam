import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'

import { gsap, ScrollTrigger } from '@/lib/gsap'
import { MOTION_QUERIES } from '@/lib/motion'

import { STEAM_DONE } from './ApproachSteam'
import { DEFAULT_PARAMS, type TerrainCameraState, type TerrainSceneApi } from './contract'
import {
  type CameraPath,
  cameraPath,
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
 *   REST       where the step is fully shown (the `#journey` anchor lands on the overview's),
 *   OUT0..1    the words fade out before the next step takes over.
 * Everything follows one progress (`cam`) taken straight from the scroll position (client feedback 2026-12-17:
 * "as much as I scroll, that much the map moves; no waiting for a motion to finish"): no catch-up, no speed cap,
 * no stop per gesture. Lenis already smooths the scroll itself, so the camera and the words move with it, 1 : 1,
 * and stop when it stops.
 *
 * Approach (before the overview, one extra slice): the way in from the event intro, after the client's brief ("flavour
 * steam drifting through the heritage regions"). No steam while the event intro fills the screen; as the scroll goes
 * on, columns of warm-white steam rise from the bottom of the screen and gather until it is white, then keep rising
 * and thin out as the camera comes down through them, from high above and turned a little, onto the overview. The
 * steam layer only gets numbers (CSS variables, see `writeSteam`); ApproachSteam draws it. The overview's words fade
 * in once the camera has landed.
 *
 * Exit (after the last dish): the way out to the kitchen. The words fade, the camera lifts off (the approach in
 * reverse) and the map dims into teal-night, the colour of the kitchen's opening panel. Desktop: the kitchen's
 * opening panel then slides in from the left over that same colour (KitchenSection). Phones: the kitchen comes up
 * into the same colour. Either way the line between the two sections is never seen.
 * The dimming follows the scroll like everything else, so it is always complete when the section leaves.
 *
 * Reduced motion: no scrubbing; the camera cuts to each step's framing and the words simply show. No steam; the
 * exit dimming stays (it only follows the scroll).
 */

const N = TOUR_STEPS.length
/** Slices of approach before the overview (the section adds as much scroll). */
export const APPROACH_SLICES = 1
/** Scroll length of one slice (svh): one per tour step, the approach and the exit use the same unit. */
export const STEP_SVH = 85
/**
 * Slices of exit after the last dish (the section adds as much scroll). On desktop the kitchen's opening panel
 * slides in over the map during exactly this scroll (KitchenSection), so it is long enough for a calm slide.
 */
export const EXIT_SLICES = 1.1
/** The exit's scroll length (svh). */
export const EXIT_SVH = EXIT_SLICES * STEP_SVH
/** All slices: the approach, one per step, the exit. Progress `cam` runs from -APPROACH_SLICES to N + EXIT_SLICES. */
const T = APPROACH_SLICES + N + EXIT_SLICES
/** Camera at the end of the exit, relative to the last stop: farther, looking more steeply down, turned. */
const EXIT_TO = { distance: 1.9, pitch: 14, heading: 12 } as const
/**
 * Exit fractions: the words fade over EXIT_WORDS, the map dims over EXIT_DIM (raw scroll). The dimming is complete
 * by EXIT_DIM_DONE; on desktop the kitchen's opening panel slides in only after that, over the same colour.
 */
const EXIT_WORDS: [number, number] = [0, 0.25]
export const EXIT_DIM_DONE = 0.42
const EXIT_DIM: [number, number] = [0.05, EXIT_DIM_DONE]
/** Camera at the start of the approach, relative to the overview: farther, looking almost straight down, turned. */
const APPROACH_FROM = { distance: 1.85, pitch: 4, heading: -14 } as const
/** Steam wash: thickens over the second part of the section's way up (`enter`), thins as the camera comes down. */
const VEIL_IN: [number, number] = [0.3, 0.9]
/** The map screen shows (under the full wash) over this part of `enter`; before, the section is transparent. */
const SCREEN_IN: [number, number] = [0.9, 0.97]
const VEIL_OUT: [number, number] = [0.06, 0.62]
/** Slice fraction the camera flight takes, from the start of a step. */
const FLY = 0.5
/** Where a step is fully shown (slice fraction): its words are in, the camera has landed. */
export const REST = 0.72
/** Words fade in over [IN0, IN1] after a flight, [IN0_STILL, IN1_STILL] when the camera stays; out over [OUT0, 1]. */
const IN0 = 0.3
const IN1 = 0.55
const IN0_STILL = 0.06
const IN1_STILL = 0.3
const OUT0 = 0.86
/** Where the stop lands across the screen: right of centre, clear of the dish panel on the left. */
const SCREEN_X = STOP_SCREEN_X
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
  if (c < 0) return { readout: 0, panel: 0 } // the approach: nothing over the steam
  if (c >= N) {
    // The exit: the last dish's words go before the map dims.
    const v = 1 - smoothstep(EXIT_WORDS[0], EXIT_WORDS[1], (c - N) / EXIT_SLICES)
    return { readout: v, panel: v }
  }
  const k = Math.min(N - 1, Math.floor(c))
  const u = c - k
  const fadeIn = flies(k) ? smoothstep(IN0, IN1, u) : smoothstep(IN0_STILL, IN1_STILL, u)
  const panelOut = k < N - 1 ? 1 - smoothstep(OUT0, 1, u) : 1
  // The readout belongs to the stop: it only fades where the camera flies, and on the overview after the approach.
  const readoutIn = flies(k) || k === 0 ? fadeIn : 1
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

/** Camera on the way down: from APPROACH_FROM (t = 0) to the overview camera (t = 1). */
function approachCamera(to: TerrainCameraState, t: number, out: TerrainCameraState): TerrainCameraState {
  const e = sineInOut(t)
  out.lon = to.lon
  out.lat = to.lat
  out.distance = to.distance * (APPROACH_FROM.distance + (1 - APPROACH_FROM.distance) * e)
  out.pitch = APPROACH_FROM.pitch + (to.pitch - APPROACH_FROM.pitch) * e
  out.heading = to.heading + APPROACH_FROM.heading * (1 - e)
  return out
}

/** Camera on the way out: from the last stop's camera (t = 0) to EXIT_TO (t = 1). */
function exitCamera(from: TerrainCameraState, t: number, out: TerrainCameraState): TerrainCameraState {
  const e = sineInOut(t)
  out.lon = from.lon
  out.lat = from.lat
  out.distance = from.distance * (1 + (EXIT_TO.distance - 1) * e)
  out.pitch = from.pitch + (EXIT_TO.pitch - from.pitch) * e
  out.heading = from.heading + EXIT_TO.heading * e
  return out
}

/**
 * Steam numbers for ApproachSteam, as CSS variables on its root (written only when they change):
 *   --steam-s      0..2  the way in: `enter` (raw scroll: the section coming up the screen) + approach (with the scroll)
 *   --steam-enter  0..1  `enter` alone
 *   --steam-veil   0..1  opacity of the wash over the whole screen
 *   --steam-out    1..0  the steam thinning as the camera comes down
 * The layer is hidden while there is no steam (before the first column rises, after the last has gone).
 * The map screen (`screen`) stays transparent until the wash is full: the event intro, held still behind it, is all
 * there is to see while the steam forms.
 */
function writeSteam(
  els: (HTMLElement | null)[],
  screen: HTMLElement | null,
  enter: number,
  a: number,
  last: { key: string },
  /** Reduced motion: no steam at all (the layer stays hidden). */
  off = false,
) {
  const way = enter + a
  const out = 1 - smoothstep(VEIL_OUT[0], VEIL_OUT[1], a)
  const veil = smoothstep(VEIL_IN[0], VEIL_IN[1], enter) * out
  const shown = a > 0 ? 1 : smoothstep(SCREEN_IN[0], SCREEN_IN[1], enter)
  const vals = [way, veil, enter, out, shown].map((v) => Math.round(v * 1000) / 1000)
  const key = vals.join()
  if (key === last.key) return
  last.key = key
  const gone = off || vals[0] <= 0 || (vals[0] >= STEAM_DONE && vals[1] <= 0)
  for (const el of els) {
    if (!el) continue
    el.style.setProperty('--steam-s', String(vals[0]))
    el.style.setProperty('--steam-veil', String(vals[1]))
    el.style.setProperty('--steam-enter', String(vals[2]))
    el.style.setProperty('--steam-out', String(vals[3]))
    el.style.visibility = gone ? 'hidden' : ''
  }
  if (screen) screen.style.opacity = vals[4] >= 1 ? '' : String(vals[4])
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
  /** Steam layers of the approach (they read the --steam-* variables, see writeSteam). */
  steam?: RefObject<HTMLElement | null>[]
  /** The pinned map screen: transparent while the steam forms over the event intro (see writeSteam). */
  screen?: RefObject<HTMLElement | null>
  /** The exit's teal-night layer over the map (its opacity follows the scroll). */
  exit?: RefObject<HTMLElement | null>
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

export function useScrollTour({ section, map, readout, panel, steam, screen, exit }: ScrollTourRefs): ScrollTour {
  const [stepIndex, setStepIndex] = useState(0)
  const [api, setApi] = useState<TerrainSceneApi | null>(null)
  const [initialCamera] = useState(() => stepCamera(TOUR_STEPS[0], 1.2, SCREEN_X))

  const apiRef = useRef<TerrainSceneApi | null>(null)

  // Everything the per-frame loop needs, in one mutable bag (no React renders per frame).
  const live = useRef({
    st: null as ScrollTrigger | null,
    cam: -APPROACH_SLICES,
    seg: 0,
    /** Cameras and flight paths for the current map aspect. */
    cams: [] as TerrainCameraState[],
    paths: [] as (CameraPath | null)[],
    pose: { lon: 0, lat: 0, distance: 0, pitch: 0, heading: 0 } as TerrainCameraState,
    dirty: true,
    readoutVis: { v: -1 },
    panelVis: { v: -1 },
    steam: { key: '' },
    exit: -1,
  })
  const steamRefs = useRef(steam)
  const screenRef = useRef(screen)
  const exitRef = useRef(exit)
  useEffect(() => {
    steamRefs.current = steam
    screenRef.current = screen
    exitRef.current = exit
  })

  const reframe = useCallback(() => {
    const el = map.current
    const aspect = el && el.clientHeight > 0 ? el.clientWidth / el.clientHeight : 1.2
    const L = live.current
    L.cams = TOUR_STEPS.map((s) => stepCamera(s, aspect, SCREEN_X))
    L.paths = TOUR_STEPS.map((_, k) => (flies(k) ? cameraPath(L.cams[k - 1], L.cams[k]) : null))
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

  // Scroll position → progress → camera, marker, words.
  useEffect(() => {
    const el = section.current
    if (!el) return
    const L = live.current
    // Touch screens (client feedback 2026-12-18, phones: "no control over how fast the dishes go by"): a flick
    // ends wherever its momentum runs out, often between two dishes. Once the scroll stops inside the tour, it
    // settles on the nearest step, fully shown; the approach and the exit are left alone.
    const touch = window.matchMedia('(pointer: coarse)').matches
    const rests = TOUR_STEPS.map((_, k) => (APPROACH_SLICES + k + REST) / T)
    const st = ScrollTrigger.create({
      trigger: el,
      start: 'top top',
      end: 'bottom bottom',
      snap: touch
        ? {
            snapTo: (p: number) => {
              if (p < rests[0] - 0.5 / T || p > rests[N - 1] + 0.5 / T) return p
              return rests.reduce((a, b) => (Math.abs(b - p) < Math.abs(a - p) ? b : a))
            },
            duration: { min: 0.25, max: 0.7 },
            delay: 0.12,
            ease: 'power2.inOut',
          }
        : undefined,
    })
    // One MediaQueryList, read every frame (matchMedia itself is costly to call per frame on slow phones).
    const reduce = window.matchMedia(MOTION_QUERIES.reduce)
    L.st = st

    const frame = () => {
      const target = Math.min(N + EXIT_SLICES - 1e-4, Math.max(-APPROACH_SLICES, st.progress * T - APPROACH_SLICES))
      const before = L.cam
      if (reduce.matches) {
        // No scrubbing: cut to the step, words fully shown (the approach shows the overview, the exit the last dish).
        L.cam = Math.min(N - 1, Math.max(0, Math.floor(target))) + REST
      } else L.cam = target

      const c = L.cam
      const k = Math.min(N - 1, Math.max(0, Math.floor(c)))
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
        if (c < 0) a.setCamera(approachCamera(L.cams[0], c / APPROACH_SLICES + 1, L.pose))
        else if (c >= N) a.setCamera(exitCamera(L.cams[N - 1], (c - N) / EXIT_SLICES, L.pose))
        else a.setCamera(path && u < FLY ? path(sineInOut(u / FLY), L.pose) : L.cams[k])
      }

      // Steam: the front rides with the page while the section comes up (raw scroll), then parts with the camera.
      const steamEls = steamRefs.current?.map((r) => r.current) ?? []
      if (steamEls.length) {
        const vh = window.innerHeight || 1
        const enter = clamp01(1 - (st.start - window.scrollY) / vh)
        const approach = reduce.matches ? 1 : clamp01(c / APPROACH_SLICES + 1)
        // Reduced motion: no steam at all, and the map screen simply shows.
        const screenEl = screenRef.current?.current ?? null
        if (reduce.matches) writeSteam(steamEls, screenEl, 0, 1, L.steam, true)
        else writeSteam(steamEls, screenEl, enter, approach, L.steam)
      }

      // Exit dimming, from the scroll: complete before the section leaves.
      const exitEl = exitRef.current?.current
      if (exitEl) {
        const dim = Math.round(smoothstep(EXIT_DIM[0], EXIT_DIM[1], (target - N) / EXIT_SLICES) * 1000) / 1000
        if (dim !== L.exit) {
          L.exit = dim
          exitEl.style.setProperty('--exit-dim', String(dim))
          exitEl.style.visibility = dim <= 0 ? 'hidden' : ''
        }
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

  return { stepIndex, step: TOUR_STEPS[stepIndex], api, onReady, initialCamera }
}

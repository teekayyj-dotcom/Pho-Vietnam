import { dishesByProvince } from '@/content'
import { type CameraState, lerpCamera, useMapCamera, useMapContext } from '@/features/map'
import { gsap, ScrollTrigger, useGSAP } from '@/lib/gsap'
import { MOTION_QUERIES } from '@/lib/motion'

import { BEATS } from './beats'
import { useJourney } from './JourneyContext'

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1)
const sineInOut = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2

/** Explore unlocks once the rendered position has settled on the finale, and locks again just above it. */
const EXPLORE_ON = 0.005
const EXPLORE_OFF = 0.03
/** Minimum framed span (degrees of latitude) for provinces with several dishes (Hà Nội, TP.HCM); default 2.4. */
const TIGHT_SPAN_DEG = 0.5
/** Cluster frames zoom past the default camera cap (MAX_K) so the city's pins read apart. */
const CLUSTER_MAX_K = 26
/** Smooth-follow time constant (ms) on top of Lenis: the "scrub" feel. */
const FOLLOW_MS = 140

export interface JourneyDriverProps {
  /** The dish index whose panel shows (−1: intro). Called only when it changes. */
  onChapter: (index: number) => void
  /** Free explore mode on / off (the finale has settled). Called only when it changes. */
  onExplore: (on: boolean) => void
}

/**
 * Scroll orchestration, rendered inside <VietnamMap> (renders nothing). One ScrollTrigger spans the
 * journey container; the scroll position maps piecewise onto ONE fractional beat index `f`:
 * each `[data-beat]` holds from "its top at the viewport top" to "its bottom at the viewport bottom",
 * and `f` moves from i to i + 1 while the transit spacer between them scrolls past.
 * `render(f)` drives everything imperatively: the camera (centre linear, zoom geometric, sine in-out),
 * DrawSVG progress per trail segment with older segments fading, the active chapter and the explore
 * unlock. React state changes only when the chapter or the explore flag changes.
 *
 * Reduced motion: no scrub; the camera snaps to the nearest beat and trails appear fully drawn.
 */
export function JourneyDriver({ onChapter, onExplore }: JourneyDriverProps) {
  const { frame } = useMapContext()
  const cam = useMapCamera()
  const { containerRef, trailRef } = useJourney()

  useGSAP(
    () => {
      const container = containerRef.current
      if (!container) return
      const els = Array.from(container.querySelectorAll<HTMLElement>('[data-beat]'))
      if (els.length !== BEATS.length) {
        console.warn(`JourneyDriver: expected ${BEATS.length} beats, found ${els.length}`)
        return
      }
      const camera = cam.camera
      const states: CameraState[] = BEATS.map((b) =>
        b.kind === 'chapter'
          ? b.tight
            ? // City cluster: frame its dish anchors, closer than the province, so the pins spread out.
              cam.framePoints(
                (dishesByProvince.get(b.codes[0]) ?? []).map((d) => d.anchor),
                { minSpan: cam.degSpan(TIGHT_SPAN_DEG), maxK: CLUSTER_MAX_K },
              )
            : cam.frameProvinces(b.codes)
          : b.kind === 'overview'
            ? cam.frameWithArchipelagos(b.codes)
            : cam.home(),
      )
      const last = BEATS.length - 1

      const segs = Array.from(trailRef.current?.querySelectorAll<SVGGElement>('[data-seg]') ?? []).map((g) => ({
        g,
        tween: gsap.fromTo(
          g.querySelectorAll('path'),
          { drawSVG: '0% 0%' },
          { drawSVG: '0% 100%', ease: 'none', duration: 1, paused: true },
        ),
      }))

      // Hold spans in page px: beat i holds over [ends[i] − (h − vh), ends[i]], travels over [ends[i], starts[i + 1]].
      let starts: number[] = []
      let ends: number[] = []
      const measure = () => {
        const vh = window.innerHeight
        starts = els.map((el) => el.getBoundingClientRect().top + window.scrollY)
        ends = els.map((el, i) => Math.max(starts[i], starts[i] + el.offsetHeight - vh))
      }
      const rawFloat = (y: number) => {
        if (y <= ends[0]) return 0
        for (let i = 0; i < last; i++) {
          if (y <= ends[i]) return i
          if (y < starts[i + 1]) {
            const span = starts[i + 1] - ends[i]
            return i + (span > 0 ? (y - ends[i]) / span : 1)
          }
        }
        return last
      }

      let chapter = Number.NaN
      // null until the first render, so the section's flag is always re-synced after a rebuild.
      let explore: boolean | null = null
      const setExplore = (on: boolean) => {
        if (on === explore) return
        explore = on
        // Leaving explore: stop any explore fly-to; the driver owns the camera again.
        if (!on) camera.kill()
        onExplore(on)
      }

      const setTrail = (dishFloat: number, fade: number, discrete: boolean) => {
        segs.forEach(({ g, tween }, j) => {
          const p = clamp01(dishFloat - j)
          const drawn = discrete ? (p >= 0.5 ? 1 : 0) : p
          tween.progress(drawn)
          g.style.visibility = drawn > 0 ? 'visible' : 'hidden'
          g.style.opacity = String(1 - 0.85 * fade * clamp01(dishFloat - j - 1))
        })
      }

      /** Render the journey at fractional beat position `f`. */
      const render = (f: number, discrete = false) => {
        const i = Math.min(Math.max(Math.floor(f), 0), last - 1)
        const te = discrete ? Math.round(f - i) : sineInOut(clamp01(f - i))
        const a = BEATS[i]
        const b = BEATS[i + 1]

        setExplore(explore ? f > last - EXPLORE_OFF : f >= last - EXPLORE_ON)
        if (!explore) camera.apply(lerpCamera(states[i], states[i + 1], te))
        setTrail(a.dishFloat + (b.dishFloat - a.dishFloat) * te, a.trailFade + (b.trailFade - a.trailFade) * te, discrete)

        const next = BEATS[Math.round(f)]?.chapter ?? -1
        if (next !== chapter) {
          chapter = next
          onChapter(next)
        }
      }

      const mm = gsap.matchMedia()
      mm.add(MOTION_QUERIES, (ctx) => {
        const reduce = Boolean(ctx.conditions?.reduce)
        measure()

        if (reduce) {
          let shown = Math.round(rawFloat(window.scrollY))
          render(shown, true)
          const sync = () => {
            const next = Math.round(rawFloat(window.scrollY))
            if (next === shown) return
            shown = next
            render(shown, true)
          }
          const st = ScrollTrigger.create({
            id: 'journey-camera',
            trigger: container,
            start: 'top bottom',
            end: 'bottom top',
            onRefresh: () => {
              measure()
              shown = Number.NaN
              sync()
            },
            onUpdate: sync,
          })
          return () => st.kill()
        }

        let target = rawFloat(window.scrollY)
        let current = target
        render(current)
        const st = ScrollTrigger.create({
          id: 'journey-camera',
          trigger: container,
          start: 'top bottom',
          end: 'bottom top',
          onRefresh: () => {
            measure()
            target = rawFloat(window.scrollY)
          },
          onUpdate: () => {
            target = rawFloat(window.scrollY)
          },
        })
        const tick = (_time: number, deltaTime: number) => {
          const diff = target - current
          if (Math.abs(diff) < 0.0005) {
            if (current !== target) {
              current = target
              render(current)
            }
            return
          }
          current += diff * (1 - Math.exp(-deltaTime / FOLLOW_MS))
          render(current)
        }
        gsap.ticker.add(tick)
        return () => {
          gsap.ticker.remove(tick)
          st.kill()
        }
      })
    },
    { dependencies: [frame, cam, onChapter, onExplore], revertOnUpdate: true },
  )

  return null
}

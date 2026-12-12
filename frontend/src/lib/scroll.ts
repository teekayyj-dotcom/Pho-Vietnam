/**
 * Smooth scroll (architecture §7.1): Lenis driven by the GSAP ticker, feeding ScrollTrigger.
 *
 * - Created only when motion is allowed. Under `prefers-reduced-motion: reduce` there is no Lenis at all
 *   (§7.4), and the instance is created / destroyed live if the preference changes.
 * - One instance for the page (module singleton), so helpers like `scrollToTarget` can reach it.
 * - `useSmoothScroll(active)`: mount it once on a page; `active = false` holds the scroll (e.g. while the
 *   loading screen is on top), because Lenis scrolls programmatically and would bypass an `overflow: hidden` lock.
 */
import 'lenis/dist/lenis.css'

import Lenis from 'lenis'
import { useEffect } from 'react'

import { gsap, ScrollTrigger } from '@/lib/gsap'
import { MOTION_QUERIES, prefersReducedMotion } from '@/lib/motion'

let lenis: Lenis | null = null
let tick: ((time: number) => void) | null = null
let held = false

/** Soft ease-out for programmatic scrolls (close to `--ease-silk`). */
const silkScroll = (t: number) => 1 - Math.pow(1 - t, 3)

function createLenis(): void {
  if (lenis) return
  const instance = new Lenis({
    autoRaf: false,
    lerp: 0.09,
    smoothWheel: true,
    wheelMultiplier: 0.9,
    stopInertiaOnNavigate: true,
  })
  instance.on('scroll', () => ScrollTrigger.update())
  tick = (time: number) => instance.raf(time * 1000)
  gsap.ticker.add(tick)
  gsap.ticker.lagSmoothing(0)
  lenis = instance
  if (held) instance.stop()
}

function destroyLenis(): void {
  if (tick) gsap.ticker.remove(tick)
  tick = null
  lenis?.destroy()
  lenis = null
  gsap.ticker.lagSmoothing(500, 33) // GSAP default
}

/** The live Lenis instance, or null (reduced motion, or not initialised). */
export function getLenis(): Lenis | null {
  return lenis
}

/**
 * Start smooth scrolling if motion is allowed, and follow later changes of the reduced-motion preference.
 * Returns the cleanup (destroys Lenis, removes the ticker callback and the media listener).
 */
export function initSmoothScroll(): () => void {
  if (typeof window === 'undefined') return () => {}
  const reduce = window.matchMedia(MOTION_QUERIES.reduce)
  const sync = () => {
    if (reduce.matches) destroyLenis()
    else createLenis()
    ScrollTrigger.refresh()
  }
  if (!reduce.matches) createLenis()
  reduce.addEventListener('change', sync)
  return () => {
    reduce.removeEventListener('change', sync)
    destroyLenis()
  }
}

/** Hold (stop) or release smooth scrolling. Remembered across a reduced-motion toggle. */
export function setSmoothScrollHeld(hold: boolean): void {
  held = hold
  if (!lenis) return
  if (hold) lenis.stop()
  else lenis.start()
}

/** Mount Lenis for the lifetime of the calling component. `active = false` holds the scroll. */
export function useSmoothScroll(active = true): void {
  useEffect(() => initSmoothScroll(), [])
  useEffect(() => {
    setSmoothScrollHeld(!active)
    return () => setSmoothScrollHeld(false)
  }, [active])
}

export interface ScrollTargetOptions {
  /** Pixels added to the target position (negative = stop above it). */
  offset?: number
  /** Move keyboard focus here (without scrolling) so the next Tab continues from the destination. */
  focus?: HTMLElement | null
}

/**
 * Scroll to an element or a y position: through Lenis when it is active, otherwise natively
 * (instant under reduced motion).
 */
export function scrollToTarget(target: HTMLElement | number, { offset = 0, focus }: ScrollTargetOptions = {}): void {
  focus?.focus({ preventScroll: true })
  if (lenis) {
    lenis.scrollTo(target, { offset, duration: 1.6, easing: silkScroll })
    return
  }
  const top =
    typeof target === 'number' ? target : target.getBoundingClientRect().top + window.scrollY
  window.scrollTo({ top: top + offset, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
}

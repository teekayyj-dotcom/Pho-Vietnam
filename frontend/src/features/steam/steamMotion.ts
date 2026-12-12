/**
 * Motion for the steam primitives (architecture §7.5). Call these inside a `useGSAP` / `gsap.matchMedia`
 * motion branch so everything reverts with the context. Under reduced motion, simply do not call them:
 * the ribbons render fully drawn and still.
 */
import { EASE, gsap, ScrollTrigger } from '@/lib/gsap'

/** Draw every ribbon upward from its base, ribbon by ribbon, threads slightly apart so it reads as silk. */
export function drawSteamIn(root: Element, { duration = 2.6, ribbonStagger = 0.45 } = {}): gsap.core.Timeline {
  const tl = gsap.timeline()
  gsap.utils.toArray<SVGGElement>('[data-steam-ribbon]', root).forEach((ribbon, r) => {
    const threads = gsap.utils.toArray<SVGPathElement>('[data-steam-thread]', ribbon)
    tl.fromTo(
      threads,
      { drawSVG: '0% 0%', opacity: 0 },
      {
        drawSVG: '0% 100%',
        opacity: 1,
        duration,
        ease: EASE.revealSoft,
        stagger: { each: 0.09, from: 'center' },
      },
      r * ribbonStagger,
    )
  })
  return tl
}

/** Hide the ribbons in their pre-draw state (used while waiting for the entrance). */
export function hideSteam(root: Element): void {
  gsap.set(gsap.utils.toArray('[data-steam-thread]', root), { drawSVG: '0% 0%', opacity: 0 })
}

/**
 * Slow ambient drift, low amplitude, `sine.inOut`: each ribbon sways and leans a little around its base
 * and breathes in opacity. Returns paused tweens: hand them to an `AmbientGroup`.
 */
export function steamDrift(root: Element, { amplitude = 6 } = {}): gsap.core.Tween[] {
  return gsap.utils.toArray<SVGGElement>('[data-steam-ribbon]', root).flatMap((ribbon, r) => {
    const dir = r % 2 === 0 ? 1 : -1
    const origin = ribbon.dataset.origin ?? '0 0'
    return [
      gsap.to(ribbon, {
        x: dir * amplitude,
        duration: 8 + r * 1.7,
        ease: EASE.ambient,
        yoyo: true,
        repeat: -1,
        paused: true,
      }),
      gsap.to(ribbon, {
        rotation: -dir * 1.4,
        svgOrigin: origin,
        duration: 11 + r * 1.3,
        ease: EASE.ambient,
        yoyo: true,
        repeat: -1,
        paused: true,
      }),
      gsap.to(ribbon, {
        opacity: 0.72,
        duration: 6.5 + r * 1.1,
        ease: EASE.ambient,
        yoyo: true,
        repeat: -1,
        delay: r * 0.8,
        paused: true,
      }),
    ]
  })
}

export interface AmbientGroup {
  /** Register (paused) ambient animations. */
  add: (...animations: gsap.core.Animation[]) => void
  /** Allow them to run (they still pause while off-screen or while the tab is hidden). */
  start: () => void
  /** Remove listeners and kill the animations. */
  kill: () => void
}

/**
 * Ambient loops that only run while `trigger` is on screen and the tab is visible.
 * Create it inside a GSAP context (its ScrollTrigger reverts with the context); call `kill()` in the
 * context's cleanup to remove the visibility listener.
 */
export function createAmbientGroup(trigger: Element, id: string): AmbientGroup {
  const animations: gsap.core.Animation[] = []
  let started = false
  let onScreen = false
  let visible = typeof document === 'undefined' || !document.hidden

  const apply = () => {
    const run = started && onScreen && visible
    for (const a of animations) {
      if (run) a.resume()
      else a.pause()
    }
  }

  const st = ScrollTrigger.create({
    id,
    trigger,
    start: 'top bottom',
    end: 'bottom top',
    onToggle: (self) => {
      onScreen = self.isActive
      apply()
    },
  })
  onScreen = st.isActive

  const onVisibility = () => {
    visible = !document.hidden
    apply()
  }
  document.addEventListener('visibilitychange', onVisibility)

  return {
    add: (...list) => {
      for (const a of list) a.pause()
      animations.push(...list)
      apply()
    },
    start: () => {
      started = true
      apply()
    },
    kill: () => {
      document.removeEventListener('visibilitychange', onVisibility)
      st.kill()
      for (const a of animations) a.kill()
      animations.length = 0
    },
  }
}

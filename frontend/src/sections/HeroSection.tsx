import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { BunnyBackgroundVideo } from '@/components/media/BunnyBackgroundVideo'
import { VIDEOS } from '@/content/videos'
import { useAppReady } from '@/lib/appReady'
import { gsap, ScrollTrigger, useGSAP } from '@/lib/gsap'
import { MOTION_QUERIES } from '@/lib/motion'
import { getLenis } from '@/lib/scroll'

/** Snap: how far a scroll must go (share of the hero) before it commits to the next section, and back. */
const SNAP_COMMIT = 0.06
/** How far the video drifts up (% of its height) over the whole hero scroll. 0 = perfectly still. */
const VIDEO_DRIFT = 5
const SNAP_DURATION = 1.1
const snapEase = (t: number) => 1 - Math.pow(1 - t, 3)

/**
 * Hero: a full-viewport video from Bunny Stream, nothing else on screen.
 * The teal `.stage` gradient shows while the video loads (and if it cannot load).
 * The page title stays in the DOM for screen readers and search engines only.
 * The video starts once the loading screen has finished.
 *
 * Scrolling away:
 * - Parallax: the video stays still on screen while the next section (the hero intro) slides up over it.
 *   Pure CSS, so it never lags the scroll (touch scrolling included): the video is `position: fixed` and the
 *   section's `clip-path` clips it to the section's own box. No ancestor may get a transform/filter, or the
 *   fixed video would scroll with it. With motion allowed the video also drifts up a touch (VIDEO_DRIFT)
 *   as it is covered; no dimming.
 * - Snap: when a scroll comes to rest part-way through the hero, the page eases to a whole section: on down
 *   to the top of the next section, on up back to the video. Done through Lenis (ScrollTrigger's own snap
 *   writes the native scroll position and fights Lenis). No Lenis (reduced motion): no snap.
 */
export function HeroSection() {
  const { t } = useTranslation()
  const ready = useAppReady()
  const rootRef = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const root = rootRef.current
      if (!root) return
      const q = gsap.utils.selector(root)
      const mm = gsap.matchMedia()

      mm.add(MOTION_QUERIES.motion, () => {
        // ── The (fixed) video drifts up a touch while the next section covers it
        gsap.to(q('[data-hero-video]'), {
          yPercent: -VIDEO_DRIFT,
          ease: 'none',
          scrollTrigger: { id: 'hero-video-drift', trigger: root, start: 'top top', end: 'bottom top', scrub: true },
        })

        // ── Snap to a whole section
        let direction = 1
        const range = ScrollTrigger.create({
          id: 'hero-snap',
          trigger: root,
          start: 'top top',
          end: 'bottom top',
          onUpdate: (self) => {
            direction = self.direction
          },
        })

        const onScrollEnd = () => {
          const lenis = getLenis()
          if (!lenis) return
          const { start, end } = range
          const y = window.scrollY
          if (y <= start + 2 || y >= end - 2) return // already on a whole section (or past the hero)
          const progress = (y - start) / (end - start)
          const target =
            direction > 0 ? (progress > SNAP_COMMIT ? end : start) : progress < 1 - SNAP_COMMIT ? start : end
          lenis.scrollTo(target, { duration: SNAP_DURATION, easing: snapEase })
        }
        ScrollTrigger.addEventListener('scrollEnd', onScrollEnd)

        return () => ScrollTrigger.removeEventListener('scrollEnd', onScrollEnd)
      })
    },
    { scope: rootRef },
  )

  return (
    <section
      ref={rootRef}
      id="hero"
      data-header-theme="stage"
      aria-labelledby="hero-title"
      className="stage relative isolate h-svh min-h-[34rem] overflow-hidden [clip-path:inset(0)]"
    >
      <h1 id="hero-title" lang="vi" className="sr-only">
        {t('hero.title')}
      </h1>

      {/* Fixed to the viewport, clipped to this section by its clip-path: stays still while the page scrolls */}
      <div className="fixed inset-0">
        <div data-hero-video="" className="absolute inset-0">
          <BunnyBackgroundVideo videoId={VIDEOS.hero} play={ready} className="absolute inset-0" />
        </div>
      </div>

      {/* Soft top scrim so the site header stays legible over bright frames */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-teal-night/45 to-transparent"
      />
    </section>
  )
}

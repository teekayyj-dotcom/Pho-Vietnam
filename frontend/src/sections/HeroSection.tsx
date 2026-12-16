import { useRef, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { BunnyBackgroundVideo } from '@/components/media/BunnyBackgroundVideo'
import { VIDEOS } from '@/content/videos'
import { useAppReady } from '@/lib/appReady'
import { gsap, ScrollTrigger, SplitText, useGSAP } from '@/lib/gsap'
import { MOTION_QUERIES, prefersReducedMotion } from '@/lib/motion'
import { getLenis, scrollToTarget } from '@/lib/scroll'
import { delimitThaiWords, hasThai, ZWSP } from '@/lib/text'

/** Snap: how far a scroll must go (share of the hero) before it commits to the next section, and back. */
const SNAP_COMMIT = 0.06
const SNAP_DURATION = 1.1
const snapEase = (t: number) => 1 - Math.pow(1 - t, 3)
/** Easing of the video's move from full-bleed into the intro's frame (applied to scroll progress). */
const morphEase = gsap.parseEase('sine.inOut')
/**
 * Exit parallax, while the next section slides up over the intro: how far each layer lags behind the page,
 * as a share of the distance scrolled (0 = scrolls normally, 1 = stands still). The copy lags more than the
 * framed video, so the two part in depth; the whole intro dims under the incoming section.
 */
const EXIT_LAG = { copy: 0.5, frame: 0.3 } as const
const EXIT_SHADE = 0.55

/**
 * Hero video → event intro, one scroll story (after kingriver.com.au's "video story", run the other way):
 *
 * 1. Hero: the Bunny Stream video fills the screen, nothing else on it. The page h1 is for screen readers
 *    and search engines only. The teal `.stage` gradient shows while the video loads (and if it cannot).
 * 2. As the page scrolls, the same video shrinks into the square frame on the right of the event intro
 *    (kicker, heading, paragraph, link on the left) and then scrolls on with it. On phones the frame sits
 *    above the copy.
 *
 * How: one media layer spans both sections, with a `sticky` viewport-sized box. Each scroll update places the
 * media between "whole viewport" and the frame's resting place (where it sits once the intro reaches the top)
 * by the eased progress (the intro's top travelling from the bottom of the screen to the top), so the video
 * only ever shrinks and moves one way; after that it scrolls on with the frame. The media box gets a non-uniform scale, its inner
 * box the inverse, so the picture keeps its proportions and always covers: transforms only, no layout.
 * Reduced motion: the same placement with the progress rounded, so the video jumps to the frame halfway.
 *
 * Exit: the next section (hero intro) scrolls up over this one. Meanwhile the copy and the framed video lag
 * behind the page at different rates (EXIT_LAG) and a teal shade deepens over both: a layered parallax
 * hand-over. Reduced motion: no lag, no shade; the next section simply follows.
 *
 * Snap: the page eases to a whole section (on down to the intro, on up back to the video). With a wheel,
 * trackpad or keys it takes over as soon as the scroll passes SNAP_COMMIT, so the motion never stops
 * half-way; with touch it starts when the scroll comes to rest. Done through Lenis; no Lenis (reduced
 * motion): no snap.
 */
export function HeroSection() {
  const { t, i18n } = useTranslation()
  const ready = useAppReady()
  const rootRef = useRef<HTMLDivElement>(null)

  // ── Video placement (always on: it is layout, not decoration)
  useGSAP(
    () => {
      const root = rootRef.current
      const box = root?.querySelector<HTMLElement>('[data-story-box]')
      const media = root?.querySelector<HTMLElement>('[data-story-media]')
      const inner = root?.querySelector<HTMLElement>('[data-story-inner]')
      const scrim = root?.querySelector<HTMLElement>('[data-story-scrim]')
      const shade = root?.querySelector<HTMLElement>('[data-story-shade]')
      const copy = root?.querySelector<HTMLElement>('[data-intro-copy]')
      const frame = root?.querySelector<HTMLElement>('[data-story-frame]')
      const hero = root?.querySelector<HTMLElement>('#hero')
      const intro = root?.querySelector<HTMLElement>('#event-intro')
      if (!root || !box || !media || !inner || !scrim || !shade || !copy || !frame || !hero || !intro) return

      const layout = () => {
        const W = box.clientWidth
        const H = box.clientHeight
        if (!W || !H) return
        const reduced = prefersReducedMotion()

        // Exit: 0 until the next section starts to come up (the intro's bottom reaches the bottom of the
        // screen), 1 once it covers the screen. Written first, so the frame box read below already includes it
        // and the video stays in its frame on this very update.
        const vh = window.innerHeight
        const exit = reduced ? 0 : gsap.utils.clamp(0, 1, 1 - root.getBoundingClientRect().bottom / vh)
        copy.style.transform = exit ? `translate3d(0, ${exit * vh * EXIT_LAG.copy}px, 0)` : ''
        frame.style.transform = exit ? `translate3d(0, ${exit * vh * EXIT_LAG.frame}px, 0)` : ''
        shade.style.opacity = String(exit * EXIT_SHADE)

        const b = box.getBoundingClientRect()
        const f = frame.getBoundingClientRect()
        const introTop = intro.getBoundingClientRect().top
        let p = gsap.utils.clamp(0, 1, 1 - introTop / Math.max(1, hero.offsetHeight))
        if (reduced) p = Math.round(p)
        const a = morphEase(p)
        const lerp = (from: number, to: number) => from + (to - from) * a

        // Aim at where the frame will rest once the intro reaches the top of the screen, not where it is now:
        // during the morph the frame is still sliding up from below, and chasing it pulls the video down and
        // back up again. Past that point the two are the same and the video rides along with the frame.
        const targetTop = f.top - b.top - Math.max(0, introTop)
        const sx = Math.max(1, lerp(W, f.width)) / W
        const sy = Math.max(1, lerp(H, f.height)) / H
        const cover = Math.max(sx, sy)
        media.style.transform = `translate3d(${lerp(0, f.left - b.left)}px, ${lerp(0, targetTop)}px, 0) scale(${sx}, ${sy})`
        inner.style.transform = `scale(${cover / sx}, ${cover / sy})`
        scrim.style.opacity = String(1 - a)
      }

      ScrollTrigger.create({
        id: 'hero-story',
        trigger: root,
        start: 'top bottom',
        end: 'bottom top',
        onUpdate: layout,
        onRefresh: layout,
      })
      layout()
    },
    { scope: rootRef },
  )

  // ── Snap to a whole section
  useGSAP(
    () => {
      const hero = rootRef.current?.querySelector<HTMLElement>('#hero')
      if (!hero) return
      const mm = gsap.matchMedia()

      mm.add(MOTION_QUERIES.motion, () => {
        let direction = 1
        let snapping = false
        let release = 0
        // Wheel / trackpad / keys: commit while the scroll is still moving. Touch: wait for it to come to rest
        // (a native touch scroll, finger or momentum, would fight a programmatic one).
        let touchInput = false
        const onTouch = () => {
          touchInput = true
        }
        const onWheel = () => {
          touchInput = false
        }

        const snapTo = (target: number) => {
          const lenis = getLenis()
          if (!lenis || snapping) return
          snapping = true
          const done = () => {
            snapping = false
            window.clearTimeout(release)
          }
          // `lock`: leftover wheel / trackpad inertia cannot pull against the snap while it runs.
          lenis.scrollTo(target, { duration: SNAP_DURATION, easing: snapEase, lock: true, onComplete: done })
          // onComplete is skipped if the scroll is cut short: never stay stuck in "snapping".
          release = window.setTimeout(done, SNAP_DURATION * 1000 + 300)
        }

        const range = ScrollTrigger.create({
          id: 'hero-snap',
          trigger: hero,
          start: 'top top',
          end: 'bottom top',
          onUpdate: (self) => {
            direction = self.direction
            if (touchInput || snapping) return
            const p = self.progress
            if (p <= 0 || p >= 1) return
            // Past the threshold the snap takes over at once, carrying the scroll on without a stop: the video
            // never freezes half-shrunk while the page waits for the scroll to settle.
            if (direction > 0 && p > SNAP_COMMIT) snapTo(self.end)
            else if (direction < 0 && p < 1 - SNAP_COMMIT) snapTo(self.start)
          },
        })

        // Touch (and any scroll that came to rest part-way): ease to the nearer whole section.
        const onScrollEnd = () => {
          if (snapping) return
          const { start, end } = range
          const y = window.scrollY
          if (y <= start + 2 || y >= end - 2) return // already on a whole section (or past the hero)
          const progress = (y - start) / (end - start)
          snapTo(direction > 0 ? (progress > SNAP_COMMIT ? end : start) : progress < 1 - SNAP_COMMIT ? start : end)
        }
        ScrollTrigger.addEventListener('scrollEnd', onScrollEnd)
        window.addEventListener('touchstart', onTouch, { passive: true })
        window.addEventListener('wheel', onWheel, { passive: true })

        return () => {
          ScrollTrigger.removeEventListener('scrollEnd', onScrollEnd)
          window.removeEventListener('touchstart', onTouch)
          window.removeEventListener('wheel', onWheel)
          window.clearTimeout(release)
        }
      })
    },
    { scope: rootRef },
  )

  // ── Intro copy entrance: the heading rises line by line from behind a mask while the video settles into
  //    its frame, then the kicker, paragraph and link. Reduced motion: everything is simply there.
  useGSAP(
    () => {
      const intro = rootRef.current?.querySelector<HTMLElement>('#event-intro')
      const title = intro?.querySelector<HTMLElement>('[data-intro-title]')
      if (!intro || !title) return
      const q = gsap.utils.selector(intro)
      const mm = gsap.matchMedia()

      mm.add(MOTION_QUERIES.motion, () => {
        const rest = [...q('[data-intro-kicker]'), ...q('[data-intro-reveal]')]
        if (!ready) {
          gsap.set([title, ...rest], { autoAlpha: 0 })
          return
        }

        const thai = hasThai(title.textContent ?? '')
        const split = SplitText.create(title, {
          type: 'lines',
          mask: 'lines',
          linesClass: 'split-line',
          aria: 'auto',
          ...(thai
            ? { prepareText: (raw: string) => delimitThaiWords(raw), wordDelimiter: { delimiter: ZWSP, replaceWith: '' } }
            : {}),
        })

        gsap
          .timeline({
            defaults: { ease: 'power3.out' },
            scrollTrigger: { id: 'event-intro-enter', trigger: intro, start: 'top 45%', once: true },
          })
          .fromTo(q('[data-intro-kicker]'), { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.9 }, 0)
          .set(title, { autoAlpha: 1 }, 0)
          .fromTo(split.lines, { yPercent: 110 }, { yPercent: 0, duration: 1.2, stagger: 0.1 }, 0.1)
          .fromTo(q('[data-intro-reveal]'), { autoAlpha: 0, y: 28 }, { autoAlpha: 1, y: 0, duration: 1, stagger: 0.15 }, 0.45)

        return () => split.revert()
      })
    },
    { scope: rootRef, dependencies: [ready, i18n.resolvedLanguage], revertOnUpdate: true },
  )

  const onCta = (event: MouseEvent<HTMLAnchorElement>) => {
    const journey = document.getElementById('journey')
    if (!journey) return
    event.preventDefault()
    scrollToTarget(journey, { focus: journey })
  }

  return (
    <div ref={rootRef} className="relative isolate bg-teal-night">
      {/* The video, over both sections: full-bleed on the hero, then in the intro's frame. Never takes clicks. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10">
        <div data-story-box="" className="sticky top-0 h-lvh w-full overflow-hidden">
          <div data-story-media="" className="absolute inset-0 origin-top-left overflow-hidden will-change-transform">
            <div data-story-inner="" className="stage absolute inset-0 will-change-transform">
              <BunnyBackgroundVideo videoId={VIDEOS.hero} play={ready} className="absolute inset-0" />
            </div>
            {/* Soft top scrim so the site header stays legible over bright frames; fades out as the video shrinks */}
            <div
              data-story-scrim=""
              className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-teal-night/45 to-transparent"
            />
          </div>
          {/* Exit shade: the intro (copy and video) dims as the next section slides over it */}
          <div data-story-shade="" className="absolute inset-0 bg-teal-night opacity-0" />
        </div>
      </div>

      <section
        id="hero"
        data-header-theme="stage"
        aria-labelledby="hero-title"
        className="relative h-svh min-h-[34rem]"
      >
        <h1 id="hero-title" lang="vi" className="sr-only">
          {t('hero.title')}
        </h1>
      </section>

      <section
        id="event-intro"
        data-header-theme="stage"
        aria-labelledby="event-intro-title"
        className="relative overflow-clip text-steam"
      >
        <div className="mx-auto grid max-w-[90rem] gap-10 px-5 pt-[clamp(6rem,14svh,8.5rem)] pb-[clamp(4rem,10svh,6rem)] md:px-10 min-h-svh lg:grid-cols-2 lg:gap-16">
          <div data-intro-copy="" className="flex flex-col justify-between gap-10 will-change-transform lg:gap-16">
            <div className="flex flex-col gap-6">
              <p
                data-intro-kicker=""
                className="font-caps text-[0.72rem] leading-[1.3] font-medium tracking-[0.28em] text-gold-pale uppercase lg:text-[0.8rem]"
              >
                {t('eventIntro.kicker')}
              </p>
              <h2
                id="event-intro-title"
                data-intro-title=""
                className="font-display text-[clamp(1.5rem,2.45vw,2.5rem)] leading-[1.16] font-bold tracking-[0.01em] text-balance text-gold uppercase"
              >
                {t('eventIntro.title')}
              </h2>
            </div>

            <div className="flex flex-col items-start gap-8 lg:max-w-[30rem]">
              <p
                data-intro-reveal=""
                className="text-[clamp(1rem,1.15vw,1.125rem)] leading-relaxed text-pretty text-steam/85"
              >
                {t('eventIntro.body')}
              </p>
              <a
                data-intro-reveal=""
                href="#journey"
                onClick={onCta}
                className="group inline-flex items-center gap-4 border border-gold/60 px-7 py-4 font-caps text-[0.75rem] leading-none font-semibold tracking-[0.2em] text-gold uppercase no-underline transition-colors duration-500 hover:border-gold hover:bg-gold hover:text-teal-night focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-pale"
              >
                {t('eventIntro.cta')}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="size-3.5 fill-current transition-transform duration-500 group-hover:translate-x-1"
                >
                  <path d="M9 4l8 8-8 8V4Z" />
                </svg>
              </a>
            </div>
          </div>

          {/* Where the video comes to rest (it is drawn by the media layer above, not in here) */}
          <div
            data-story-frame=""
            className="order-first aspect-square w-full lg:order-none lg:w-[min(100%,calc(100svh-15rem))] lg:self-end lg:justify-self-end"
          />
        </div>
      </section>
    </div>
  )
}

import { useRef, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'

import logoGold from '@/assets/identity/logo-dark.png'
import ribbonWave from '@/assets/identity/ribbon-wave.png'
import { createAmbientGroup, drawSteamIn, hideSteam, steamDrift } from '@/features/steam'
import { useAppReady } from '@/lib/appReady'
import { EASE, gsap, useGSAP } from '@/lib/gsap'
import { isLowEndDevice, MOTION_QUERIES } from '@/lib/motion'
import { scrollToTarget } from '@/lib/scroll'

import { PhoBowlLineArt } from './hero/PhoBowlLineArt'

/**
 * Hero (content-flow §1, architecture §4.2 / §7.5 / §8): a full-viewport teal stage after the landscape
 * poster. Tracked event line, centred gold logo, lead line, ribbon waves across the lower part, a white
 * line-art phở bowl with silky steam, and a scroll cue.
 *
 * Layering (back → front): stage gradient (`.stage`) → back ribbon wave → front ribbon wave → bowl + steam → copy.
 * Every animated piece has up to three nested wrappers so tweens never fight over the same transform:
 * `data-hero-lift` (scroll handover) → `data-hero-enter` (entrance) → `data-hero-drift` (ambient).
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

      // Reduced motion: no branch at all. Everything is visible, drawn and still (CSS defaults).
      mm.add(MOTION_QUERIES.motion, () => {
        const steam = root.querySelector<SVGGElement>('[data-bowl-steam]')
        const bowlLines = q('[data-bowl-line]')
        const enter = (name: string) => q(`[data-hero-enter="${name}"]`)
        const lift = (name: string) => q(`[data-hero-lift="${name}"]`)
        const vh = () => window.innerHeight

        // ── Scroll handover: as the hero leaves, the logo lifts and fades, the waves slide apart
        //    with parallax, the steam rises and thins. Wrappers only, so it never fights the entrance.
        gsap
          .timeline({
            defaults: { ease: 'none' },
            scrollTrigger: {
              id: 'hero-handover',
              trigger: root,
              start: 'top top',
              end: 'bottom top',
              scrub: 0.8,
              invalidateOnRefresh: true,
            },
          })
          .to(lift('cue'), { opacity: 0, duration: 0.15 }, 0)
          .to(lift('kicker'), { y: () => -0.08 * vh(), opacity: 0, duration: 0.45 }, 0)
          .to(lift('logo'), { y: () => -0.2 * vh(), scale: 0.94, duration: 1 }, 0)
          .to(lift('logo'), { opacity: 0, duration: 0.55, ease: 'power1.in' }, 0.1)
          .to(lift('lead'), { y: () => -0.12 * vh(), opacity: 0, duration: 0.5 }, 0)
          .to(lift('wave-back'), { xPercent: -12, yPercent: -14, duration: 1 }, 0)
          .to(lift('wave-front'), { xPercent: 9, yPercent: 8, duration: 1 }, 0)
          .to(lift('bowl'), { y: () => 0.1 * vh(), duration: 1 }, 0)
          .to(steam ?? [], { y: -110, scaleX: 0.8, transformOrigin: '50% 100%', duration: 1 }, 0)
          .to(steam ?? [], { opacity: 0, duration: 0.55, ease: 'sine.in' }, 0.05)

        // ── Ambient loops: only after the entrance, paused off-screen and while the tab is hidden.
        const ambient = createAmbientGroup(root, 'hero-ambient')
        const cleanup = () => ambient.kill()

        if (!ready) {
          // The loading screen is still on top: hold everything in its pre-entrance state.
          gsap.set([...enter('kicker'), ...enter('logo'), ...enter('lead'), ...enter('cue')], { opacity: 0 })
          gsap.set([...enter('wave-back'), ...enter('wave-front')], { opacity: 0 })
          gsap.set(bowlLines, { drawSVG: '0% 0%', opacity: 0 })
          if (steam) hideSteam(steam)
          return cleanup
        }

        // ── Entrance (after the loader): kicker → logo from a soft blur → waves glide in from the
        //    sides → lead → the bowl draws → the steam draws upward, then drifts.
        const softBlur = !isLowEndDevice()
        const intro = gsap.timeline({ defaults: { ease: EASE.revealSoft } })
        intro
          .fromTo(enter('kicker'), { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 1.4 }, 0)
          .fromTo(
            enter('logo'),
            { opacity: 0, y: 28, filter: softBlur ? 'blur(10px)' : 'none' },
            { opacity: 1, y: 0, filter: softBlur ? 'blur(0px)' : 'none', duration: 2, ease: EASE.reveal, clearProps: 'filter' },
            0.25,
          )
          .fromTo(enter('wave-back'), { xPercent: -14, opacity: 0 }, { xPercent: 0, opacity: 1, duration: 2.6 }, 0.35)
          .fromTo(enter('wave-front'), { xPercent: 12, opacity: 0 }, { xPercent: 0, opacity: 1, duration: 2.8 }, 0.5)
          .fromTo(enter('lead'), { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 1.6 }, 1)
          .fromTo(
            bowlLines,
            { drawSVG: '0% 0%', opacity: 0 },
            { drawSVG: '0% 100%', opacity: 1, duration: 2, ease: 'power1.inOut', stagger: 0.05 },
            1.1,
          )
          .fromTo(enter('cue'), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 1.4 }, 2.8)
        if (steam) intro.add(drawSteamIn(steam), 2.3)
        intro.add(() => ambient.start(), 2.6)

        if (steam) ambient.add(...steamDrift(steam))
        ambient.add(
          gsap.to(q('[data-hero-drift="wave-front"]'), {
            x: 18,
            y: -6,
            duration: 13,
            ease: EASE.ambient,
            yoyo: true,
            repeat: -1,
          }),
          gsap.to(q('[data-hero-drift="wave-back"]'), {
            x: -14,
            y: 5,
            duration: 15,
            ease: EASE.ambient,
            yoyo: true,
            repeat: -1,
          }),
          gsap.to(q('[data-hero-cue-dot]'), {
            keyframes: { y: [-4, 30], opacity: [0, 1, 1, 0], easeEach: 'none' },
            ease: EASE.ambient,
            duration: 2.6,
            repeat: -1,
            repeatDelay: 0.9,
          }),
        )

        return cleanup
      })
    },
    { scope: rootRef, dependencies: [ready], revertOnUpdate: true },
  )

  const onCue = (event: MouseEvent<HTMLAnchorElement>) => {
    const book = document.getElementById('book')
    if (!book) return
    event.preventDefault()
    scrollToTarget(book, { focus: book })
  }

  return (
    <section
      ref={rootRef}
      id="hero"
      data-header-theme="stage"
      aria-labelledby="hero-title"
      className="stage relative isolate h-svh min-h-[34rem] overflow-hidden"
    >
      {/* Ribbon waves (identity artwork), lower part of the stage */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div
          data-hero-lift="wave-back"
          className="absolute bottom-[34svh] -left-[40vw] w-[150vw] sm:bottom-[30svh] sm:-left-[24vw] sm:w-[100vw] lg:bottom-[26svh] lg:-left-[10vw] lg:w-[66vw]"
        >
          <div data-hero-enter="wave-back">
            <div data-hero-drift="wave-back" className="will-change-transform">
              <img src={ribbonWave} alt="" width={758} height={286} decoding="async" className="h-auto w-full -scale-x-100 opacity-20" />
            </div>
          </div>
        </div>
        <div
          data-hero-lift="wave-front"
          className="absolute -bottom-[6svh] -left-[62vw] w-[220vw] sm:-left-[30vw] sm:w-[150vw] lg:-bottom-[15svh] lg:-left-[6vw] lg:w-[112vw]"
        >
          <div data-hero-enter="wave-front">
            <div data-hero-drift="wave-front" className="will-change-transform">
              <img src={ribbonWave} alt="" width={758} height={286} decoding="async" className="h-auto w-full opacity-95" />
            </div>
          </div>
        </div>
      </div>

      {/* Line-art phở bowl with rising steam (placeholder art) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[clamp(6.75rem,15svh,8.5rem)] left-1/2 w-[min(60vw,18rem,30svh)] -translate-x-1/2 text-steam lg:right-[5vw] lg:bottom-[6svh] lg:left-auto lg:w-[clamp(17rem,24vw,26rem)] lg:translate-x-0"
      >
        <div data-hero-lift="bowl">
          <PhoBowlLineArt className="h-auto w-full" />
        </div>
      </div>

      {/* Copy */}
      <div className="relative mx-auto flex h-full max-w-5xl flex-col items-center px-6 pt-[clamp(5.5rem,15svh,9.5rem)] pb-[clamp(1rem,3.5svh,2.25rem)] text-center">
        <div data-hero-lift="kicker">
          <p
            data-hero-enter="kicker"
            className="font-caps text-[clamp(0.8rem,1vw,1rem)] leading-[1.3] font-medium tracking-[0.3em] text-gold-pale uppercase"
          >
            {t('hero.kicker')}
          </p>
        </div>

        <div data-hero-lift="logo" className="mt-[clamp(1.5rem,5svh,3.5rem)]">
          <h1 id="hero-title" lang="vi" className="sr-only">
            {t('hero.title')}
          </h1>
          <img
            data-hero-enter="logo"
            src={logoGold}
            alt={t('brand.logoAlt')}
            width={566}
            height={379}
            fetchPriority="high"
            decoding="async"
            className="h-auto w-[clamp(11.5rem,26vw,20rem)] select-none"
            draggable={false}
          />
        </div>

        <div data-hero-lift="lead" className="mt-[clamp(1.25rem,3.5svh,2.25rem)]">
          <p
            data-hero-enter="lead"
            className="max-w-[34ch] text-[clamp(1rem,1.25vw,1.2rem)] leading-relaxed text-pretty text-steam/90"
          >
            {t('hero.lead')}
          </p>
        </div>

        <div data-hero-lift="cue" className="mt-auto">
          <a
            data-hero-enter="cue"
            href="#book"
            onClick={onCue}
            className="inline-flex flex-col items-center gap-3 rounded-full px-4 py-2 text-steam/85 [text-shadow:0_1px_12px_var(--color-teal-night)] no-underline transition-colors duration-500 hover:text-steam focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-pale"
          >
            <span className="font-caps text-[0.72rem] leading-[1.3] font-medium tracking-[0.28em] uppercase">
              {t('hero.scrollCue')}
            </span>
            <span aria-hidden="true" className="relative block h-10 w-2 overflow-hidden">
              <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-steam/25" />
              <span data-hero-cue-dot="" className="absolute top-0 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-gold-pale" />
            </span>
          </a>
        </div>
      </div>
    </section>
  )
}

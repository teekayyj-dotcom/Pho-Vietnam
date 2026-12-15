import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import ribbonWave from '@/assets/identity/ribbon-wave.png'
import chefPhoto from '@/assets/people/chef-quan.jpg'
import { LangRuns } from '@/features/journey/panels/LangRuns'
import { KitchenMedia } from '@/features/kitchen/KitchenMedia'
import { DARK_TONES, INTRO_W, STAGES, type PanelTone, type StageItem, type StagePanel } from '@/features/kitchen/stages'
import { BOWL_STEAM, createAmbientGroup, drawSteamIn, hideSteam, SteamRibbons, steamDrift } from '@/features/steam'
import { EASE, gsap, ScrollTrigger, useGSAP } from '@/lib/gsap'
import { stripLangTags } from '@/lib/text'
import { cn } from '@/lib/utils'

import '@/features/kitchen/kitchen.css'

/** Same condition as kitchen.css's horizontal-strip block. */
const HORIZONTAL = '(min-width: 1024px) and (prefers-reduced-motion: no-preference)'
const STACKED = '(max-width: 1023.98px) and (prefers-reduced-motion: no-preference)'

/** An item reveals when its leading edge crosses this fraction of the screen (canvas: 78% across, 85% down). */
const H_START = 0.78
const V_START = 'top 85%'

const TONE: Record<PanelTone, { bg: string; title: string; body: string; kicker: string; numeral: string }> = {
  cream: { bg: 'bg-cream', title: 'text-ink', body: 'text-ink-soft', kicker: 'text-plum', numeral: 'text-sand-gold/22' },
  sand: { bg: 'bg-sand-light', title: 'text-ink', body: 'text-ink-soft', kicker: 'text-plum', numeral: 'text-sand-gold/30' },
  teal: { bg: 'bg-teal-deep', title: 'text-steam', body: 'text-gold-pale', kicker: 'text-gold', numeral: 'text-gold/14' },
  night: { bg: 'bg-teal-night', title: 'text-steam', body: 'text-gold-pale', kicker: 'text-gold', numeral: 'text-gold/14' },
}

/** Custom properties for kitchen.css (unitless design px and the stacked grid). */
function vars(entries: Record<string, string | number | undefined>): CSSProperties {
  const style: Record<string, string | number> = {}
  for (const [key, value] of Object.entries(entries)) if (value !== undefined) style[`--${key}`] = value
  return style as CSSProperties
}

/** Typed `t` takes literal keys only; the stage keys are built from ids. */
type LooseT = (key: string, options?: Record<string, unknown>) => string

/*
 * "In the kitchen": the five steps of making phở, told as a story right after the map journey
 * (approved canvas, 2026-12-15).
 *
 * Desktop with motion: the section pins and the vertical scroll slides a strip of six panels sideways (intro + five
 * steps); every photo, clip and paragraph has its own trigger on the strip (containerAnimation), the big step
 * numbers drift slower than the strip, steam draws itself over the broth pot, and a pill at the bottom shows the
 * step and the progress. Phones, tablets and reduced motion: the same panels stacked down the page, revealed as
 * they scroll in (reduced motion: no animation, everything visible).
 *
 * The header follows the panel under the middle of the screen (the strip has several under it at once).
 */
export function KitchenSection() {
  const { t } = useTranslation('kitchen')
  const tk = t as unknown as LooseT
  const rootRef = useRef<HTMLElement>(null)
  const pinRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const hudRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLSpanElement>(null)
  const [chapter, setChapter] = useState(-1)

  useGSAP(
    () => {
      const root = rootRef.current
      const pin = pinRef.current
      const track = trackRef.current
      const hud = hudRef.current
      const bar = barRef.current
      if (!root || !pin || !track || !hud || !bar) return

      const panels = gsap.utils.toArray<HTMLElement>('[data-kitchen-panel]', root)
      const steam = root.querySelector<SVGSVGElement>('[data-kitchen-steam]')
      let current = -2
      const show = (index: number) => {
        if (index === current) return
        current = index
        setChapter(index)
      }
      const hudVisible = (on: boolean) => gsap.to(hud, { autoAlpha: on ? 1 : 0, duration: 0.4, overwrite: true })
      const progress = (p: number) => gsap.set(bar, { scaleX: p })

      const mm = gsap.matchMedia()

      // ── Desktop: pinned horizontal strip.
      mm.add(HORIZONTAL, () => {
        const distance = () => Math.max(0, track.scrollWidth - window.innerWidth)

        // The panels' own header marks would all sit under the header at once, so the section carries one:
        // the transparent "stage" header only while every panel under it is dark, else the cream bar (readable
        // over anything).
        const marks = panels.map((p) => p.getAttribute('data-header-theme'))
        panels.forEach((p) => p.removeAttribute('data-header-theme'))
        const theme = (from: number, to: number) => {
          const dark = panels.every(
            (panel, i) => panel.offsetLeft >= to || panel.offsetLeft + panel.offsetWidth <= from || marks[i] === 'stage',
          )
          const mark = dark ? 'stage' : 'light'
          if (root.getAttribute('data-header-theme') !== mark) root.setAttribute('data-header-theme', mark)
        }

        // The step shown in the pill is the panel under the middle of the screen.
        const sync = (p: number) => {
          const left = p * distance()
          const center = left + window.innerWidth / 2
          let index = 0
          panels.forEach((panel, i) => {
            if (panel.offsetLeft <= center) index = i
          })
          theme(left, left + window.innerWidth)
          show(index - 1)
          progress(p)
        }
        sync(0)

        const strip = gsap.to(track, {
          x: () => -distance(),
          ease: 'none',
          scrollTrigger: {
            id: 'kitchen-strip',
            trigger: pin,
            pin,
            start: 'top top',
            end: () => `+=${distance()}`,
            scrub: 1,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            onUpdate: (self) => sync(self.progress),
            onToggle: (self) => hudVisible(self.isActive),
          },
        })

        // Items already on screen when the strip starts reveal with the section; the rest along the strip.
        const trackLeft = track.getBoundingClientRect().left
        const onStrip = (el: Element) => {
          const left = el.getBoundingClientRect().left - trackLeft
          return left > window.innerWidth * H_START
            ? { trigger: el, containerAnimation: strip, start: `left ${H_START * 100}%` }
            : { trigger: root, start: 'top 55%' }
        }
        reveal(root, (el) => ({ ...onStrip(el), toggleActions: 'play none none reverse' }), 'left')

        // Step numbers drift slower than the strip.
        const u = () => window.innerHeight / 900
        gsap.utils.toArray<HTMLElement>('[data-kitchen-numeral]', root).forEach((numeral) => {
          gsap.fromTo(
            numeral,
            { x: () => -200 * u() },
            {
              x: () => 200 * u(),
              ease: 'none',
              scrollTrigger: {
                trigger: numeral.parentElement,
                containerAnimation: strip,
                start: 'left right',
                end: 'right left',
                scrub: true,
                invalidateOnRefresh: true,
              },
            },
          )
        })

        const ambient = steam ? playSteam(steam, onStrip(steam)) : null

        return () => {
          ambient?.kill()
          panels.forEach((p, i) => {
            const mark = marks[i]
            if (mark) p.setAttribute('data-header-theme', mark)
          })
          root.removeAttribute('data-header-theme')
        }
      })

      // ── Phones and tablets: stacked panels.
      mm.add(STACKED, () => {
        reveal(root, (el) => ({ trigger: el, start: V_START, toggleActions: 'play none none none' }), 'bottom')

        ScrollTrigger.create({
          trigger: root,
          start: 'top center',
          end: 'bottom center',
          onToggle: (self) => hudVisible(self.isActive),
          onUpdate: (self) => progress(self.progress),
        })
        panels.forEach((panel, i) => {
          ScrollTrigger.create({
            trigger: panel,
            start: 'top center',
            end: 'bottom center',
            onToggle: (self) => {
              if (self.isActive) show(i - 1)
            },
          })
        })

        const ambient = steam ? playSteam(steam, { trigger: steam, start: 'top 75%' }) : null
        return () => ambient?.kill()
      })
    },
    { scope: rootRef },
  )

  const stage = chapter >= 0 ? STAGES[chapter] : null

  return (
    <section ref={rootRef} id="kitchen" aria-labelledby="kitchen-title" className="kitchen relative">
      <div ref={pinRef} className="kitchen-pin">
        <div ref={trackRef} className="kitchen-track">
          <IntroPanel />
          {STAGES.map((panel, i) => (
            <StagePanelView key={panel.id} panel={panel} n={i + 1} tk={tk} />
          ))}
        </div>
      </div>

      {/* Step and progress: a copy of the headings, for sighted orientation only. */}
      <div
        ref={hudRef}
        aria-hidden="true"
        className="invisible fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] left-1/2 z-(--z-hud) flex -translate-x-1/2 items-center gap-4 rounded-full bg-ink/85 px-5 py-2.5 font-caps text-[0.66rem] font-semibold tracking-[0.12em] whitespace-nowrap text-steam uppercase opacity-0 lg:gap-5 lg:px-6 lg:py-3 lg:text-xs"
      >
        <span className="text-gold">
          {stage ? tk('progress.step', { n: String(chapter + 1).padStart(2, '0'), total: '05' }) : tk('progress.intro')}
        </span>
        {stage ? <span>{tk(`stages.${stage.id}.title`)}</span> : null}
        <span className="relative h-px w-[clamp(5rem,15vw,13.75rem)] bg-steam/25 max-sm:hidden">
          <span ref={barRef} className="absolute inset-0 origin-left scale-x-0 bg-gold" />
        </span>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------------------ motion helpers */

type TriggerVars = ScrollTrigger.Vars

/**
 * Entrance of every `[data-reveal]` element (hidden here, in JS, so it shows without it and under reduced
 * motion). `wipe` opens toward the strip's direction: from the left edge on desktop, from the bottom when stacked.
 */
function reveal(root: HTMLElement, trigger: (el: HTMLElement) => TriggerVars, wipeFrom: 'left' | 'bottom') {
  const closed = wipeFrom === 'left' ? 'inset(0% 100% 0% 0%)' : 'inset(100% 0% 0% 0%)'
  const horizontal = wipeFrom === 'left'
  gsap.utils.toArray<HTMLElement>('[data-reveal]', root).forEach((el) => {
    const delay = Number(el.dataset.delay ?? 0)
    const scrollTrigger = trigger(el)
    switch (el.dataset.reveal) {
      case 'wipe':
        gsap.fromTo(
          el,
          { clipPath: closed },
          { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.4, ease: 'power2.inOut', delay, scrollTrigger },
        )
        break
      case 'slide':
        gsap.from(el, {
          autoAlpha: 0,
          ...(horizontal ? { x: 96 } : { y: 40 }),
          duration: 1.1,
          ease: EASE.reveal,
          delay,
          scrollTrigger,
        })
        break
      case 'fade':
        gsap.from(el, { autoAlpha: 0, duration: 1, ease: EASE.revealSoft, delay, scrollTrigger })
        break
      default:
        gsap.from(el, { autoAlpha: 0, y: horizontal ? 56 : 40, duration: 1.1, ease: EASE.reveal, delay, scrollTrigger })
    }
  })
}

/** Steam over the broth pot: hidden, drawn in when it scrolls in, then drifting while on screen. */
function playSteam(svg: SVGSVGElement, trigger: TriggerVars) {
  hideSteam(svg)
  const ambient = createAmbientGroup(svg, 'kitchen-steam')
  ambient.add(...steamDrift(svg))
  const draw = drawSteamIn(svg, { duration: 2.4 }).pause()
  ScrollTrigger.create({
    ...trigger,
    once: true,
    onEnter: () => {
      draw.play()
      ambient.start()
    },
  })
  return ambient
}

/* ------------------------------------------------------------------------------ panels */

function IntroPanel() {
  const { t } = useTranslation('kitchen')
  return (
    <div
      data-kitchen-panel="intro"
      data-header-theme="stage"
      className="kitchen-panel kitchen-intro bg-teal-night"
      style={vars({ pw: INTRO_W })}
    >
      <img src={ribbonWave} alt="" aria-hidden="true" width={758} height={286} decoding="async" className="kitchen-ribbon" />
      <div data-reveal="rise" className="kitchen-intro-copy">
        <p className="kitchen-intro-script text-gold">{t('intro.script')}</p>
        <p className="kitchen-kicker text-gold-pale">{t('intro.kicker')}</p>
        <h2 id="kitchen-title" className="kitchen-intro-title text-steam">
          {t('intro.titleLine1')}
          <br />
          {t('intro.titleLine2')}
        </h2>
        <p className="kitchen-intro-lead text-gold-pale">
          <LangRuns text={t('intro.lead')} />
        </p>
        <p className="kitchen-cue kitchen-kicker text-gold">
          <span>{t('intro.cue')}</span>
          <svg data-cue="right" width="40" height="14" viewBox="0 0 40 14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M0 7h38M32 1l6 6-6 6" />
          </svg>
          <svg data-cue="down" width="14" height="24" viewBox="0 0 14 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M7 0v22M1 16l6 6 6-6" />
          </svg>
        </p>
      </div>
    </div>
  )
}

function StagePanelView({ panel, n, tk }: { panel: StagePanel; n: number; tk: LooseT }) {
  const tone = TONE[panel.tone]
  const dark = DARK_TONES.has(panel.tone)
  const number = String(n).padStart(2, '0')

  return (
    <div
      data-kitchen-panel={panel.id}
      data-header-theme={dark ? 'stage' : 'light'}
      aria-labelledby={`kitchen-${panel.id}`}
      role="group"
      className={cn('kitchen-panel', tone.bg)}
      style={vars({ pw: panel.w })}
    >
      <span
        data-kitchen-numeral=""
        aria-hidden="true"
        className={cn('kitchen-numeral', tone.numeral)}
        style={vars({ nx: panel.numeral.x, ny: panel.numeral.y })}
      >
        {number}
      </span>
      <div className="kitchen-grid">
        {panel.items.map((item) => (
          <div
            key={item.id}
            data-kind={item.kind}
            data-reveal={item.kind === 'spices' ? undefined : item.reveal}
            data-delay={item.delay}
            className={cn('kitchen-item', item.kind === 'media' && 'kitchen-frame')}
            style={vars({
              x: item.d.x,
              y: item.d.y,
              w: item.d.w,
              h: item.d.h,
              span: item.m?.span,
              rows: item.m?.rows,
              aspect: item.m?.aspect,
            })}
          >
            {renderItem(item, { panel, number, tone, dark, tk })}
          </div>
        ))}
      </div>
    </div>
  )
}

interface ItemContext {
  panel: StagePanel
  number: string
  tone: (typeof TONE)[PanelTone]
  dark: boolean
  tk: LooseT
}

function renderItem(item: StageItem, { panel, number, tone, dark, tk }: ItemContext): ReactNode {
  const key = (k: string) => `stages.${panel.id}.${k}`
  switch (item.kind) {
    case 'text':
      return (
        <div className="kitchen-text">
          <p className={cn('kitchen-kicker', tone.kicker)}>{tk('stageKicker', { n: number })}</p>
          <h3 id={`kitchen-${panel.id}`} className={cn('kitchen-title', tone.title)}>
            {tk(key('title'))}
          </h3>
          <p className={cn('kitchen-body', tone.body)}>
            <LangRuns text={tk(key('body'))} />
          </p>
        </div>
      )
    case 'media':
      return (
        <KitchenMedia
          media={item.media}
          dark={dark}
          alt={item.alt ? stripLangTags(tk(key(item.alt))) : ''}
          caption={item.caption ? <LangRuns text={tk(key(item.caption))} /> : undefined}
          overlay={
            item.media.steam ? (
              <svg
                data-kitchen-steam=""
                aria-hidden="true"
                viewBox="0 0 420 520"
                className="pointer-events-none absolute top-[14%] left-[10%] h-[56%] w-[80%] opacity-80"
              >
                <SteamRibbons set={BOWL_STEAM} tone="stage" />
              </svg>
            ) : undefined
          }
        />
      )
    case 'caption':
      return <p className={cn('kitchen-caption', tone.body)}>{tk(key('caption'))}</p>
    case 'line':
      return <p className={cn('kitchen-line', tone.title)}>{tk(key('line'))}</p>
    case 'spices':
      return (
        <ul className="kitchen-spices" role="list">
          {item.spices.map((spice, i) => (
            <li key={spice} data-reveal={item.reveal} data-delay={0.15 * i} className="kitchen-spice">
              <div className="kitchen-spice-frame">
                <KitchenMedia media={{ type: 'photo', note: tk(key(`spices.${spice}`)) }} dark={dark} round />
              </div>
              <span className={cn('kitchen-spice-label', tone.body)}>{tk(key(`spices.${spice}`))}</span>
            </li>
          ))}
        </ul>
      )
    case 'quote':
      return (
        <figure className="kitchen-quote">
          <img src={chefPhoto} alt="" width={745} height={745} loading="lazy" decoding="async" />
          <div>
            <blockquote className={tone.title}>{tk(key('quote'))}</blockquote>
            <figcaption className="text-gold-deep">{tk(key('quoteBy'))}</figcaption>
          </div>
        </figure>
      )
    case 'closing':
      return (
        <div>
          <p className="kitchen-closing text-gold-deep">{tk(key('closing'))}</p>
          <p className={cn('kitchen-next', tone.body)}>
            {tk(key('next'))} <span aria-hidden="true">↓</span>
          </p>
        </div>
      )
  }
}

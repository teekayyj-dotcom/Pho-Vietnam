import './loader.css'

import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { markAppReady } from '@/lib/appReady'
import { EASE, gsap, useGSAP } from '@/lib/gsap'
import { prefersReducedMotion } from '@/lib/motion'

import { logoUrl, ribbonUrl, startLoading } from './preload'

/** Minimum time on screen: first visit of the session, then later loads in the same session. */
const MIN_FIRST_MS = 1600
const MIN_REPEAT_MS = 500
/** Never hold the site longer than this, whatever is still pending. */
const HARD_CAP_MS = 6000
/** If the logo / ribbon have not decoded by then, start the entrance anyway. */
const VISUALS_WAIT_MS = 1200
/** Per-frame (60 fps) easing factor of the displayed progress towards its goal. */
const PROGRESS_EASE = 0.14

const SEEN_KEY = 'pho-thai.loader-seen'

/** Steam wisps lifting off the ribbon's crest, in the ribbon PNG's coordinate space (758 × 286). */
const WISP_A = 'M404 90 C384 40 440 -8 414 -66 S378 -168 420 -244'
const WISP_B = 'M456 82 C474 36 424 -2 450 -58 S490 -148 460 -214'

/** Set once the loader has finished: a remount (HMR, route tree changes) never shows it again. */
let finishedOnce = false

function readSeen(): boolean {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1'
  } catch {
    return false
  }
}

function writeSeen(): void {
  try {
    sessionStorage.setItem(SEEN_KEY, '1')
  } catch {
    // storage unavailable: the next load simply counts as a first visit
  }
}

/** Read once per page load so a StrictMode remount sees the same answer. */
let repeatVisit: boolean | null = null
function isRepeatVisit(): boolean {
  repeatVisit ??= readSeen()
  return repeatVisit
}

/**
 * Lock page scroll and mark #root busy. Returns an idempotent release that restores exactly what was there.
 * Only the <html> element is touched (body styles stay free for dialogs); `scrollbar-gutter: stable`
 * keeps the page width unchanged when the scrollbar is hidden and comes back.
 */
function lockPage(): () => void {
  const html = document.documentElement
  const root = document.getElementById('root')
  const prevOverflow = html.style.getPropertyValue('overflow')
  const prevOverflowPriority = html.style.getPropertyPriority('overflow')
  const prevGutter = html.style.getPropertyValue('scrollbar-gutter')
  const prevGutterPriority = html.style.getPropertyPriority('scrollbar-gutter')
  const prevBusy = root?.getAttribute('aria-busy') ?? null
  // The page behind the overlay is not reachable by keyboard or assistive tech until the loader is gone.
  const prevInert = root?.inert ?? false

  html.style.setProperty('overflow', 'hidden')
  html.style.setProperty('scrollbar-gutter', 'stable')
  root?.setAttribute('aria-busy', 'true')
  if (root) root.inert = true

  let released = false
  return () => {
    if (released) return
    released = true
    if (prevOverflow) html.style.setProperty('overflow', prevOverflow, prevOverflowPriority)
    else html.style.removeProperty('overflow')
    if (prevGutter) html.style.setProperty('scrollbar-gutter', prevGutter, prevGutterPriority)
    else html.style.removeProperty('scrollbar-gutter')
    if (prevBusy === null) root?.removeAttribute('aria-busy')
    else root?.setAttribute('aria-busy', prevBusy)
    if (root) root.inert = prevInert
  }
}

/**
 * Full-screen loading screen (architecture §7.5, §8; content-flow §1). Sits above every route and the
 * language gate until the identity images and web fonts are ready, then lifts away and calls
 * `markAppReady()`, which the gate and the hero wait for.
 */
export function Loader() {
  const [finished, setFinished] = useState(() => finishedOnce)
  if (finished || typeof document === 'undefined') return null
  return createPortal(<LoaderOverlay onFinished={() => setFinished(true)} />, document.body)
}

function LoaderOverlay({ onFinished }: { onFinished: () => void }) {
  const { t, i18n } = useTranslation()
  const [done, setDone] = useState(false)

  const rootRef = useRef<HTMLDivElement>(null)
  const curtainRef = useRef<HTMLDivElement>(null)
  const centerRef = useRef<HTMLDivElement>(null)
  const logoRef = useRef<HTMLImageElement>(null)
  const ribbonRef = useRef<HTMLDivElement>(null)
  const ribbonImgRef = useRef<HTMLImageElement>(null)
  const wispsRef = useRef<SVGSVGElement>(null)
  const meterRef = useRef<HTMLDivElement>(null)
  const progressRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const pctRef = useRef<HTMLSpanElement>(null)
  const edgeRef = useRef<HTMLDivElement>(null)
  const releaseRef = useRef<(() => void) | null>(null)

  // Latest translator for the ticker (it outlives renders).
  const tRef = useRef(t)
  useLayoutEffect(() => {
    tRef.current = t
  }, [t])

  // Scroll lock + aria-busy, before first paint. Cleanup restores (also on a StrictMode fake unmount).
  useLayoutEffect(() => {
    const release = lockPage()
    releaseRef.current = release
    return release
  }, [])

  useGSAP(
    (_ctx, contextSafe) => {
      const safe = contextSafe ?? (<T,>(fn: T) => fn)
      const load = startLoading(document.documentElement.lang === 'th' || i18n.resolvedLanguage === 'th')
      const reduce = prefersReducedMotion()
      const repeat = isRepeatVisit()
      const minMs = repeat ? MIN_REPEAT_MS : MIN_FIRST_MS
      /** Later loads in the session: the same choreography, played faster. */
      const speed = repeat ? 2.5 : 1

      let alive = true
      let allSettled = false
      let displayed = 0
      let shownInt = -1
      let exiting = false
      let entrance: gsap.core.Timeline | null = null
      let visualsTimer = 0

      const bar = barRef.current
      const pct = pctRef.current
      const progress = progressRef.current

      const render = (value: number) => {
        if (bar) bar.style.transform = `scaleX(${value})`
        const n = Math.floor(value * 100)
        if (n === shownInt) return
        shownInt = n
        if (pct) pct.textContent = `${n}%`
        if (progress) {
          progress.setAttribute('aria-valuenow', String(n))
          progress.setAttribute('aria-valuetext', tRef.current('loader.progress', { value: n }))
        }
      }
      render(0)

      void load.done.then(() => {
        allSettled = true
      })

      /* ---------- Entrance (motion only) ---------- */
      const startEntrance = safe(() => {
        if (!alive || entrance || exiting || reduce) return
        window.clearTimeout(visualsTimer)
        const ribbonImg = ribbonImgRef.current
        const logo = logoRef.current
        const wisps = wispsRef.current
        const tl = gsap.timeline({ defaults: { ease: EASE.reveal } }).timeScale(speed)
        // The ribbon sweeps in from the left along the lower band, unfurling slightly as it arrives.
        tl.fromTo(
          ribbonImg,
          { xPercent: -22, scaleX: 0.9, transformOrigin: '0% 100%' },
          { xPercent: 0, scaleX: 1, duration: 2.6, ease: EASE.revealSoft },
          0,
        ).fromTo(ribbonImg, { opacity: 0 }, { opacity: 1, duration: 1.4, ease: EASE.revealSoft }, 0)
        // The logo: blur-to-sharp with a slight rise, like a shape surfacing through steam.
        tl.fromTo(
          logo,
          { opacity: 0, y: 14, scale: 1.015, filter: 'blur(10px)' },
          { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', duration: 1.9, clearProps: 'filter' },
          0.35,
        )
        // Steam wisps drawn upward from the ribbon's crest: draw in, travel, release.
        if (wisps) {
          const strands = Array.from(wisps.querySelectorAll<SVGGElement>('.loader__wisp'))
          strands.forEach((strand) => gsap.set(strand.querySelectorAll('path'), { drawSVG: '0% 0%' }))
          tl.to(wisps, { opacity: 1, duration: 1.2, ease: EASE.revealSoft }, 0.9)
          strands.forEach((strand, i) => {
            const paths = strand.querySelectorAll('path')
            const wisp = gsap.timeline({ repeat: -1, repeatDelay: 0.5, delay: 0.9 / speed + i * 1.3 })
            wisp
              .fromTo(paths, { drawSVG: '0% 0%' }, { drawSVG: '0% 100%', duration: 2.6, ease: EASE.ambient })
              .to(paths, { drawSVG: '100% 100%', duration: 2.2, ease: 'sine.in' }, '>-0.3')
              .fromTo(strand, { y: 0 }, { y: -16, duration: 4.5, ease: 'none' }, 0)
          })
        }
        entrance = tl
      })

      if (!reduce) {
        gsap.fromTo(
          meterRef.current,
          { opacity: 0, y: 6 },
          { opacity: 1, y: 0, duration: 1 / speed, delay: 0.15 / speed, ease: EASE.revealSoft },
        )
        void load.visualsReady.then(() => startEntrance())
        visualsTimer = window.setTimeout(() => startEntrance(), VISUALS_WAIT_MS)
      }

      /* ---------- Finish ---------- */
      const finish = () => {
        if (!alive || finishedOnce) return
        finishedOnce = true
        releaseRef.current?.()
        writeSeen()
        markAppReady()
        onFinished()
      }

      /* ---------- Exit ---------- */
      const runExit = safe(() => {
        if (!alive) return
        if (reduce) {
          gsap.to(rootRef.current, { opacity: 0, duration: 0.4, ease: 'none', onComplete: finish })
          return
        }
        const vh = () => window.innerHeight
        const ex = gsap.timeline({ defaults: { ease: EASE.ambient }, onComplete: finish })
        if (repeat) ex.timeScale(1.6)
        // The logo settles, the meter and the steam fade.
        ex.to(meterRef.current, { opacity: 0, y: -6, duration: 0.5, ease: 'sine.in' }, 0)
          .to(logoRef.current, { scale: 0.975, y: -6, duration: 0.9 }, 0)
          .to(wispsRef.current, { opacity: 0, duration: 0.6 }, 0)
          // The ribbon slides out to the right.
          .to(ribbonRef.current, { xPercent: 10, opacity: 0, duration: 1.3, ease: 'power1.in' }, 0.2)
          // The curtain lifts: its lower edge rises, with a gold hairline riding it, and the content drifts up.
          .fromTo(
            curtainRef.current,
            { clipPath: 'inset(0% 0% 0% 0%)' },
            { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.15, ease: 'power3.inOut' },
            0.6,
          )
          .fromTo(
            edgeRef.current,
            { y: 0 },
            { y: () => -vh(), duration: 1.15, ease: 'power3.inOut' },
            0.6,
          )
          .to(edgeRef.current, { keyframes: { opacity: [0, 0.55, 0.55, 0] }, duration: 1.15, ease: 'none' }, 0.6)
          .to(centerRef.current, { y: () => -0.08 * vh(), opacity: 0, duration: 0.95, ease: 'power2.in' }, 0.6)
          .set(rootRef.current, { pointerEvents: 'none' }, 0.6)
      })

      const startExit = safe(() => {
        if (exiting || !alive) return
        exiting = true
        gsap.ticker.remove(tick)
        window.clearTimeout(visualsTimer)
        setDone(true)
        if (entrance && entrance.progress() < 1) {
          // Let the entrance land, gently accelerated, before lifting away.
          gsap.to(entrance, { timeScale: speed * 3, duration: 0.3, ease: 'sine.in' })
          void entrance.then(() => runExit())
        } else {
          runExit()
        }
      })

      /* ---------- Progress loop ---------- */
      function tick() {
        const elapsed = performance.now() - load.startedAt
        const capped = elapsed >= HARD_CAP_MS
        const real = allSettled || capped ? 1 : load.completed / load.total
        // Never faster than the minimum display time, never ahead of the real work.
        const goal = capped ? 1 : Math.min(real, elapsed / minMs, 1)
        const k = 1 - Math.pow(1 - PROGRESS_EASE, gsap.ticker.deltaRatio(60))
        displayed = Math.max(displayed, displayed + (goal - displayed) * k)
        if (goal >= 1 && 1 - displayed < 0.004) displayed = 1
        render(displayed)
        if (displayed >= 1) startExit()
      }
      gsap.ticker.add(tick)

      return () => {
        alive = false
        gsap.ticker.remove(tick)
        window.clearTimeout(visualsTimer)
      }
    },
    { scope: rootRef },
  )

  return (
    <div ref={rootRef} className="loader" role="status" aria-live="polite">
      <div ref={curtainRef} className="loader__curtain">
        <div ref={ribbonRef} className="loader__ribbon" aria-hidden="true">
          <img
            ref={ribbonImgRef}
            className="loader__ribbon-img"
            src={ribbonUrl}
            width={758}
            height={286}
            alt=""
            decoding="async"
            draggable={false}
          />
          <svg ref={wispsRef} className="loader__wisps" viewBox="0 0 758 286" focusable="false">
            <defs>
              <linearGradient id="loader-wisp" gradientUnits="userSpaceOnUse" x1="0" y1="96" x2="0" y2="-250">
                <stop offset="0" style={{ stopColor: 'var(--color-steam)', stopOpacity: 0 }} />
                <stop offset="0.2" style={{ stopColor: 'var(--color-steam)', stopOpacity: 0.5 }} />
                <stop offset="0.6" style={{ stopColor: 'var(--color-steam)', stopOpacity: 0.26 }} />
                <stop offset="1" style={{ stopColor: 'var(--color-steam)', stopOpacity: 0 }} />
              </linearGradient>
            </defs>
            {/* Each wisp: a wide, very faint body under a fine thread, so it reads as steam, not a line. */}
            <g fill="none" stroke="url(#loader-wisp)" strokeLinecap="round">
              <g className="loader__wisp">
                <path d={WISP_A} strokeWidth="9" opacity="0.2" />
                <path d={WISP_A} strokeWidth="1.4" />
              </g>
              <g className="loader__wisp">
                <path d={WISP_B} strokeWidth="7" opacity="0.18" />
                <path d={WISP_B} strokeWidth="1" />
              </g>
            </g>
          </svg>
        </div>

        <div ref={centerRef} className="loader__center">
          <img
            ref={logoRef}
            className="loader__logo"
            src={logoUrl}
            width={324}
            height={166}
            alt={t('brand.logoAlt')}
            decoding="async"
            fetchPriority="high"
            draggable={false}
          />
          <div ref={meterRef} className="loader__meter">
            <div
              ref={progressRef}
              className="loader__track"
              role="progressbar"
              aria-label={t('loader.label')}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div ref={barRef} className="loader__bar" />
            </div>
            <span ref={pctRef} className="loader__pct" aria-hidden="true" />
          </div>
        </div>
      </div>
      <div ref={edgeRef} className="loader__edge" aria-hidden="true" />
      <span className="sr-only">{done ? t('loader.done') : t('loader.label')}</span>
    </div>
  )
}

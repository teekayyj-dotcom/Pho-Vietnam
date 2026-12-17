/**
 * The book section (content-flow §2 steps 2–4; book-flow-research option C): the printed book, opened and read
 * page by page (its pages are the PDF's own, pages.ts / BookSpreads.tsx). It ends the page.
 *
 * One scroll-scrubbed progress (0..1) over a tall section with a sticky full-viewport stage. Each frame is a
 * pure function of that progress and of the geometry measured from the DOM spread (bookTimeline.ts), applied
 * to the DOM book and, while it is shown, to the lazy three.js book, which therefore always match:
 *
 *   the closed book turns toward the viewer, the cover opens around the spine (three.js), crossfade to the
 *   DOM book, which prints in; the book flattens and is framed for reading ("Open the book" lands there);
 *   then the scroll turns the pages one by one, with a pause on every spread (narrow screens: one page at a
 *   time, the view moving from the left page to the right one, then following the turning page); the last
 *   spread holds to the end.
 *
 * Works with or without Lenis (ScrollTrigger + native sticky). Reduced motion: stacked panels, no 3D.
 */
import { lazy, Suspense, useCallback, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { gsap, ScrollTrigger, useGSAP } from '@/lib/gsap'
import { MOTION_QUERIES } from '@/lib/motion'
import { scrollToTarget } from '@/lib/scroll'
import { cn } from '@/lib/utils'

import type { BookSceneApi } from './BookScene'
import { BookPanels, BookSpreads3D } from './BookSpreads'
import {
  type BookFrame,
  type BookGeometry,
  computeFrame,
  hingeZ,
  OPEN_PROGRESS,
  TOTAL_SVH,
  wrapTransform,
} from './bookTimeline'
import { supportsWebGL, useMediaQuery, useNearViewport } from './hooks'

const BookScene = lazy(() => import('./BookScene'))

/** One page at a time below this (kept in sync with `.pho-book-stage[data-narrow]`). */
export const BOOK_NARROW_QUERY = '(max-width: 767px), (max-aspect-ratio: 1/1)'
/** Height of the pinned book: the timeline's scroll length plus the sticky stage itself. */
const SCROLL_LENGTH = `${TOTAL_SVH + 100}svh`

const BUTTON =
  'inline-flex min-h-11 items-center justify-center rounded-full px-7 py-3 text-sm font-semibold transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-teal-deep'

export interface BookSectionProps {
  /** Section id (in-page links). */
  id?: string
  className?: string
}

export function BookSection(props: BookSectionProps) {
  const reduced = useMediaQuery(MOTION_QUERIES.reduce)
  return reduced ? <BookStatic {...props} /> : <BookScroll {...props} />
}

/* ------------------------------------------------------------------------------------------ shared */

function OpenAction({ onOpen, openRef }: { onOpen: () => void; openRef?: React.Ref<HTMLButtonElement> }) {
  const { t } = useTranslation('book')
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <button ref={openRef} type="button" onClick={onOpen} className={cn(BUTTON, 'bg-teal text-steam hover:bg-teal-deep')}>
        {t('actions.open')}
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------------------------------ scroll mode */

interface Leaf {
  el: HTMLElement
  front: HTMLElement | null
  back: HTMLElement | null
  /** Last written visibility (only leaves next to the open spread are drawn). */
  shown: boolean | null
}

interface Parts {
  scene: HTMLElement
  wrap: HTMLElement
  cover: HTMLElement
  leaves: Leaf[]
  under: HTMLElement
  shadowLeft: HTMLElement
  shades: Record<'coverFront' | 'coverBack', HTMLElement>
  /** The printed pages (their pictures), faded in as the book opens. */
  texts: HTMLElement[]
}

function collectParts(stage: HTMLElement): Parts | null {
  const q = (name: string) => stage.querySelector<HTMLElement>(`[data-book="${name}"]`)
  const scene = q('scene')
  const wrap = q('wrap')
  const cover = q('cover')
  const under = q('under')
  const shadowLeft = q('shadow-left')
  const coverFront = q('shade-cover-front')
  const coverBack = q('shade-cover-back')
  if (!scene || !wrap || !cover || !under || !shadowLeft || !coverFront || !coverBack) return null
  const leaves = Array.from(stage.querySelectorAll<HTMLElement>('[data-book="leaf"]'), (el) => ({
    el,
    front: el.querySelector<HTMLElement>('[data-shade="front"]'),
    back: el.querySelector<HTMLElement>('[data-shade="back"]'),
    shown: null,
  }))
  return {
    scene,
    wrap,
    cover,
    leaves,
    under,
    shadowLeft,
    shades: { coverFront, coverBack },
    texts: Array.from(stage.querySelectorAll<HTMLElement>('[data-book-text]')),
  }
}

const px = (v: string) => Number.parseFloat(v) || 0

/** Measure the DOM spread (untransformed layout sizes): the three.js book is sized from this. */
function measure(stage: HTMLElement, parts: Parts, narrow: boolean): BookGeometry | null {
  const board = stage.querySelector<HTMLElement>('[data-book="board"]')
  const boardEdge = stage.querySelector<HTMLElement>('[data-book="board-edge"]')
  const blockEdge = stage.querySelector<HTMLElement>('[data-book="block-edge"]')
  if (!board || !boardEdge || !blockEdge) return null
  const wcs = getComputedStyle(parts.wrap)
  const pageW = px(wcs.width) / 2
  const pageH = px(wcs.height)
  if (!pageW || !pageH) return null
  const sceneW = parts.scene.clientWidth
  const sceneH = parts.scene.clientHeight
  return {
    pageW,
    pageH,
    thickness: px(getComputedStyle(blockEdge).height),
    board: px(getComputedStyle(boardEdge).height),
    overhang: px(getComputedStyle(board).width) - pageW,
    perspective: px(getComputedStyle(parts.scene).perspective) || pageH * 3.2,
    stageW: stage.clientWidth,
    stageH: stage.clientHeight,
    offsetX: px(wcs.left) + px(wcs.marginLeft) + pageW - sceneW / 2,
    offsetY: px(wcs.top) + px(wcs.marginTop) + pageH / 2 - sceneH / 2,
    narrow,
  }
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/** Show or hide an element, writing only on change. */
const setShown = (leaf: { el: HTMLElement; shown: boolean | null }, on: boolean) => {
  if (leaf.shown === on) return
  leaf.shown = on
  leaf.el.style.visibility = on ? '' : 'hidden'
}

const show = (el: HTMLElement | null, opacity: number, collapse = false) => {
  if (!el) return
  el.style.opacity = opacity.toFixed(3)
  const hidden = opacity <= 0.001
  // A faded-out button also leaves the flow (collapse), so the one still shown stays centred.
  if (collapse) el.style.display = hidden ? 'none' : ''
  else el.style.visibility = hidden ? 'hidden' : 'visible'
}

function BookScroll({ id = 'book', className }: BookSectionProps) {
  const { t, i18n } = useTranslation('book')
  const lang = i18n.resolvedLanguage ?? 'en'
  const narrow = useMediaQuery(BOOK_NARROW_QUERY)
  const headingId = `${id}-title`

  const rootRef = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const glRef = useRef<HTMLDivElement>(null)
  const hintRef = useRef<HTMLParagraphElement>(null)
  const openRef = useRef<HTMLButtonElement>(null)
  const greetingRef = useRef<HTMLHeadingElement>(null)

  const partsRef = useRef<Parts | null>(null)
  const geoRef = useRef<BookGeometry | null>(null)
  const progressRef = useRef({ p: 0 })
  const triggerRef = useRef<ScrollTrigger | null>(null)
  const sceneApiRef = useRef<BookSceneApi | null>(null)
  const sceneReadyRef = useRef(false)
  /** Last values written (the under page's visibility, the pages' print-in opacity). */
  const underRef = useRef<{ el: HTMLElement; shown: boolean | null } | null>(null)
  const textRef = useRef('')

  const [webgl] = useState(() => typeof document !== 'undefined' && supportsWebGL())
  const near = useNearViewport(rootRef, '120% 0px')

  /** Apply the current frame to the DOM book, the UI and the three.js book. */
  const draw = useCallback(() => {
    const parts = partsRef.current
    const g = geoRef.current
    if (!parts || !g) return
    const f: BookFrame = computeFrame(progressRef.current.p, g)
    const T = g.thickness

    parts.wrap.style.transform = wrapTransform(f)
    parts.cover.style.transform = `translateZ(${hingeZ(f.cover, T).toFixed(2)}px) rotateY(${(-180 * f.cover).toFixed(3)}deg)`

    // The leaves: each turns in its own slice of `turn`. Unturned ones stack on the right (the first on top),
    // turned ones on the left (the last turned on top), a hair apart. Only the leaves next to the open spread
    // are drawn: the top of each stack and the one turning; the rest are hidden under them anyway.
    const turning = (p: number) => Math.sin(Math.PI * p) * 0.75
    const n = parts.leaves.length
    const gap = Math.min(0.4, T / (n + 4))
    const top = Math.floor(f.turn)
    parts.leaves.forEach((leaf, j) => {
      const on = j >= top - 1 && j <= top + 1
      setShown(leaf, on)
      if (!on) return
      const tj = clamp01(f.turn - j)
      // Pages lift a few degrees from the spine once the DOM spread is shown (flat again for reading).
      const angle = -180 * tj + f.lift * lerp(-2.2, 3, tj)
      const z = lerp(T - j * gap, 1.5 + j * gap, tj)
      leaf.el.style.transform = `translateZ(${z.toFixed(2)}px) rotateY(${angle.toFixed(3)}deg)`
      if (leaf.front) leaf.front.style.opacity = (tj < 0.5 ? turning(tj) : 0).toFixed(3)
      if (leaf.back) leaf.back.style.opacity = (tj >= 0.5 ? turning(tj) : 0).toFixed(3)
    })
    if (underRef.current) setShown(underRef.current, top >= n - 1)
    parts.under.style.transform = `translateZ(${(T - n * gap - 0.5).toFixed(2)}px) rotateY(${(-1.4 * f.lift).toFixed(3)}deg)`

    parts.shades.coverFront.style.opacity = (f.cover < 0.5 ? turning(f.cover) : 0).toFixed(3)
    parts.shades.coverBack.style.opacity = (f.cover >= 0.5 ? turning(f.cover) : 0).toFixed(3)
    // Squared so the left contact shadow builds late in the opening instead of a grey patch half-way.
    parts.shadowLeft.style.opacity = (f.cover * f.cover).toFixed(3)
    const text = f.text.toFixed(3)
    if (text !== textRef.current) {
      textRef.current = text
      for (const el of parts.texts) el.style.setProperty('opacity', text)
    }

    // Handoff: while the three.js book is up, the DOM book waits underneath (opacity 0, still in the
    // accessibility tree); during the crossfade it is fully there and only the canvas fades out.
    const gl = sceneReadyRef.current
    parts.scene.style.opacity = gl && f.skin >= 0.999 ? '0' : '1'
    show(glRef.current, gl ? f.skin : 0)

    show(hintRef.current, f.hint)
    show(openRef.current, f.openUi, true)

    sceneApiRef.current?.update(f)

  }, [])

  // Measure the DOM spread, fit the text, size the three.js book from it. Again on resize, fonts, language.
  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    let raf = 0
    const run = () => {
      raf = 0
      const parts = collectParts(stage)
      if (!parts) return
      partsRef.current = parts
      underRef.current = { el: parts.under, shown: null }
      textRef.current = ''
      const g = measure(stage, parts, narrow)
      if (!g) return
      geoRef.current = g
      sceneApiRef.current?.setGeometry(g)
      draw()
    }
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(run)
    }
    run()
    const ro = new ResizeObserver(schedule)
    ro.observe(stage)
    const fonts = document.fonts
    fonts?.addEventListener('loadingdone', schedule)
    void fonts?.ready.then(schedule)
    return () => {
      ro.disconnect()
      fonts?.removeEventListener('loadingdone', schedule)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [narrow, lang, draw])

  // One scrubbed progress for the whole section (works with Lenis feeding ScrollTrigger, or native scroll).
  useGSAP(
    () => {
      const root = rootRef.current
      if (!root) return
      const tween = gsap.fromTo(
        progressRef.current,
        { p: 0 },
        {
          p: 1,
          ease: 'none',
          onUpdate: draw,
          scrollTrigger: { id: `${id}-scroll`, trigger: root, start: 'top top', end: 'bottom bottom', scrub: 0.6 },
        },
      )
      triggerRef.current = tween.scrollTrigger ?? null
      draw()
      return () => {
        triggerRef.current = null
      }
    },
    { scope: rootRef, dependencies: [id, draw] },
  )

  const onScene = useCallback(
    (api: BookSceneApi | null, ready: boolean) => {
      sceneApiRef.current = api
      sceneReadyRef.current = api !== null && ready
      if (api && geoRef.current) api.setGeometry(geoRef.current)
      draw()
    },
    [draw],
  )

  const openBook = () => {
    const st = triggerRef.current
    if (!st) return
    scrollToTarget(st.start + (st.end - st.start) * OPEN_PROGRESS, { focus: greetingRef.current })
  }

  return (
    <section
      ref={rootRef}
      id={id}
      data-header-theme="light"
      aria-labelledby={headingId}
      tabIndex={-1}
      className={cn('pointer-events-none relative z-[2] text-ink outline-none', className)}
      style={{ height: SCROLL_LENGTH }}
    >
      <div ref={stageRef} className="pho-book-stage pointer-events-auto bg-cream" data-narrow={narrow || undefined}>
        <BookSpreads3D headingId={headingId} greetingRef={greetingRef} />

        <div ref={glRef} className="pointer-events-none absolute inset-0" style={{ opacity: 0, visibility: 'hidden' }}>
          {webgl && near ? (
            <Suspense fallback={null}>
              <BookScene onReady={onScene} className="absolute inset-0" />
            </Suspense>
          ) : null}
        </div>

        <div className="pho-book-ui">
          <p ref={hintRef} className="pho-caps text-[0.72rem] text-ink-soft" aria-hidden="true">
            {t('hint')}
          </p>
          <OpenAction onOpen={openBook} openRef={openRef} />
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------------------------------ reduced motion */

function BookStatic({ id = 'book', className }: BookSectionProps) {
  const narrow = useMediaQuery(BOOK_NARROW_QUERY)
  const headingId = `${id}-title`
  const rootRef = useRef<HTMLElement>(null)
  const spreadRef = useRef<HTMLDivElement>(null)
  const greetingRef = useRef<HTMLHeadingElement>(null)

  // Plain crossfades as each panel arrives (opacity only: no flips, no tilt, no scrub).
  useGSAP(
    () => {
      for (const panel of gsap.utils.toArray<HTMLElement>('[data-book-panel]')) {
        gsap.fromTo(
          panel,
          { opacity: 0 },
          {
            opacity: 1,
            duration: 0.35,
            ease: 'none',
            scrollTrigger: { trigger: panel, start: 'top 85%', toggleActions: 'play none none reverse' },
          },
        )
      }
    },
    { scope: rootRef },
  )

  return (
    <section
      ref={rootRef}
      id={id}
      data-header-theme="light"
      aria-labelledby={headingId}
      tabIndex={-1}
      className={cn('relative bg-cream px-5 py-24 text-ink outline-none', className)}
    >
      <BookPanels
        headingId={headingId}
        greetingRef={greetingRef}
        narrow={narrow}
        spreadRef={spreadRef}
        actions={
          <OpenAction
            onOpen={() => spreadRef.current && scrollToTarget(spreadRef.current, { offset: -48, focus: greetingRef.current })}
          />
        }
      />
    </section>
  )
}

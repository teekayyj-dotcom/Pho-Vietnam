/**
 * The book section (content-flow §2 steps 2–4; book-flow-research option C).
 *
 * One scroll-scrubbed progress (0..1) over a tall section with a sticky full-viewport stage. Each frame is a
 * pure function of that progress and of the geometry measured from the DOM spread (bookTimeline.ts), applied
 * to the DOM book and, while it is shown, to the lazy three.js book, which therefore always match:
 *
 *   0.000–0.120  the closed book turns toward the viewer         (three.js)
 *   0.120–0.290  the cover opens around the spine, the book settles into the handoff tilt 27° / −10°
 *   0.293–0.330  crossfade: canvas out, DOM spread in             (handoff)
 *   0.330–0.375  the page text prints in, pages lift from the spine   ("Open the book" → 0.40)
 *   0.430–0.540  page turn → spread 2   (narrow: the view follows the leaf to the left, bridge page)
 *   0.555–0.655  the book flattens, the camera frames spread 2 (narrow: the bridge page) straight on
 *   0.655–0.800  hold on the bridge text, to be read
 *   0.800–0.930  zoom / pan into the right (map) page until it fills the viewport, then hold
 *
 * The section is TOTAL_SVH + 100svh tall (bookTimeline.ts): the book timeline runs over the first
 * SCROLL_SVH of scroll, then EXIT_SVH dissolves the stage into the next section held underneath.
 *
 * Works with or without Lenis (ScrollTrigger + native sticky). Reduced motion: stacked panels, no 3D.
 */
import { lazy, type ReactNode, Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { gsap, type ScrollTrigger, useGSAP } from '@/lib/gsap'
import { MOTION_QUERIES } from '@/lib/motion'
import { scrollToTarget } from '@/lib/scroll'
import { cn } from '@/lib/utils'

import type { BookSceneApi } from './BookScene'
import { BookPanels, BookSpreads3D } from './BookSpreads'
import {
  type BookFrame,
  type BookGeometry,
  BOOK_END,
  computeFrame,
  EXIT_SVH,
  exitProgress,
  hingeZ,
  OPEN_PROGRESS,
  TOTAL_SVH,
  wrapTransform,
} from './bookTimeline'
import type { CoverText } from './coverArt'
import { supportsWebGL, useMediaQuery, useNearViewport } from './hooks'

const BookScene = lazy(() => import('./BookScene'))

/** One page at a time below this (kept in sync with `.pho-book-stage[data-narrow]`). */
export const BOOK_NARROW_QUERY = '(max-width: 767px), (max-aspect-ratio: 1/1)'
/** Height of the pinned book: the timeline's scroll length plus the sticky stage itself. */
const SCROLL_LENGTH = `${TOTAL_SVH + 100}svh`

const BUTTON =
  'inline-flex min-h-11 items-center justify-center rounded-full px-7 py-3 text-sm font-semibold transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-teal-deep'

export interface BookSectionProps {
  /** Section id (in-page links, "skip to" targets). */
  id?: string
  /** Replaces the placeholder "printed map" panel on spread 2's right page. */
  mapSlot?: ReactNode
  className?: string
}

export function BookSection(props: BookSectionProps) {
  const reduced = useMediaQuery(MOTION_QUERIES.reduce)
  return reduced ? <BookStatic {...props} /> : <BookScroll {...props} />
}

/* ------------------------------------------------------------------------------------------ shared */

/** Scroll past the section, to the element after it (focusing it when it is a focus target). */
function skipPast(section: HTMLElement | null, offset = 0) {
  if (!section) return
  const next = section.nextElementSibling
  if (next instanceof HTMLElement) {
    scrollToTarget(next, { offset, focus: next.hasAttribute('tabindex') ? next : null })
  } else {
    scrollToTarget(section.getBoundingClientRect().bottom + window.scrollY)
  }
}

function Actions({
  onOpen,
  onSkip,
  openRef,
  skipRef,
}: {
  onOpen: () => void
  onSkip: () => void
  openRef?: React.Ref<HTMLButtonElement>
  skipRef?: React.Ref<HTMLButtonElement>
}) {
  const { t } = useTranslation('book')
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <button ref={openRef} type="button" onClick={onOpen} className={cn(BUTTON, 'bg-teal text-steam hover:bg-teal-deep')}>
        {t('actions.open')}
      </button>
      <button
        ref={skipRef}
        type="button"
        onClick={onSkip}
        className={cn(
          BUTTON,
          'border border-teal-deep/35 bg-cream/80 text-teal-deep hover:border-teal-deep/60 hover:bg-sand-light',
        )}
      >
        {t('actions.skip')}
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------------------------------ scroll mode */

interface Parts {
  scene: HTMLElement
  wrap: HTMLElement
  cover: HTMLElement
  leaf: HTMLElement
  under: HTMLElement
  shadowLeft: HTMLElement
  shades: Record<'coverFront' | 'coverBack' | 'leafFront' | 'leafBack', HTMLElement>
  texts: HTMLElement[]
}

function collectParts(stage: HTMLElement): Parts | null {
  const q = (name: string) => stage.querySelector<HTMLElement>(`[data-book="${name}"]`)
  const scene = q('scene')
  const wrap = q('wrap')
  const cover = q('cover')
  const leaf = q('leaf')
  const under = q('under')
  const shadowLeft = q('shadow-left')
  const coverFront = q('shade-cover-front')
  const coverBack = q('shade-cover-back')
  const leafFront = q('shade-leaf-front')
  const leafBack = q('shade-leaf-back')
  if (!scene || !wrap || !cover || !leaf || !under || !shadowLeft || !coverFront || !coverBack || !leafFront || !leafBack)
    return null
  return {
    scene,
    wrap,
    cover,
    leaf,
    under,
    shadowLeft,
    shades: { coverFront, coverBack, leafFront, leafBack },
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

/** Shrink a page's type (`--fit`) until its text fits the page, for every language and screen. */
function fitPages(stage: HTMLElement) {
  for (const el of stage.querySelectorAll<HTMLElement>('[data-book-fit]')) {
    let fit = 1
    el.style.setProperty('--fit', '1')
    while (fit > 0.66 && el.scrollHeight > el.clientHeight + 1) {
      fit -= 0.03
      el.style.setProperty('--fit', fit.toFixed(2))
    }
  }
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const show = (el: HTMLElement | null, opacity: number, collapse = false) => {
  if (!el) return
  el.style.opacity = opacity.toFixed(3)
  const hidden = opacity <= 0.001
  // A faded-out button also leaves the flow (collapse), so the one still shown stays centred.
  if (collapse) el.style.display = hidden ? 'none' : ''
  else el.style.visibility = hidden ? 'hidden' : 'visible'
}

function BookScroll({ id = 'book', mapSlot, className }: BookSectionProps) {
  const { t, i18n } = useTranslation('book')
  const lang = i18n.resolvedLanguage ?? 'en'
  const narrow = useMediaQuery(BOOK_NARROW_QUERY)
  const headingId = `${id}-title`

  const rootRef = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const glRef = useRef<HTMLDivElement>(null)
  const hintRef = useRef<HTMLParagraphElement>(null)
  const openRef = useRef<HTMLButtonElement>(null)
  const skipRef = useRef<HTMLButtonElement>(null)
  const greetingRef = useRef<HTMLHeadingElement>(null)

  const partsRef = useRef<Parts | null>(null)
  const geoRef = useRef<BookGeometry | null>(null)
  const progressRef = useRef({ p: 0 })
  const triggerRef = useRef<ScrollTrigger | null>(null)
  const sceneApiRef = useRef<BookSceneApi | null>(null)
  const sceneReadyRef = useRef(false)

  const [webgl] = useState(() => typeof document !== 'undefined' && supportsWebGL())
  const near = useNearViewport(rootRef, '120% 0px')

  /** Apply the current frame to the DOM book, the UI and the three.js book. */
  const draw = useCallback(() => {
    const parts = partsRef.current
    const g = geoRef.current
    if (!parts || !g) return
    const p = progressRef.current.p
    const f: BookFrame = computeFrame(Math.min(1, p / BOOK_END), g)
    const T = g.thickness

    parts.wrap.style.transform = wrapTransform(f)
    parts.cover.style.transform = `translateZ(${hingeZ(f.cover, T).toFixed(2)}px) rotateY(${(-180 * f.cover).toFixed(3)}deg)`
    // Pages lift a few degrees from the spine once the DOM spread is shown (flat again for the map).
    const leafAngle = -180 * f.turn + f.lift * lerp(-2.2, 3, f.turn)
    parts.leaf.style.transform = `translateZ(${lerp(T, 1.5, f.turn).toFixed(2)}px) rotateY(${leafAngle.toFixed(3)}deg)`
    parts.under.style.transform = `translateZ(${(T - 1).toFixed(2)}px) rotateY(${(-1.4 * f.lift).toFixed(3)}deg)`

    const turning = (p: number) => Math.sin(Math.PI * p) * 0.75
    parts.shades.coverFront.style.opacity = (f.cover < 0.5 ? turning(f.cover) : 0).toFixed(3)
    parts.shades.coverBack.style.opacity = (f.cover >= 0.5 ? turning(f.cover) : 0).toFixed(3)
    parts.shades.leafFront.style.opacity = (f.turn < 0.5 ? turning(f.turn) : 0).toFixed(3)
    parts.shades.leafBack.style.opacity = (f.turn >= 0.5 ? turning(f.turn) : 0).toFixed(3)
    // Squared so the left contact shadow builds late in the opening instead of a grey patch half-way.
    parts.shadowLeft.style.opacity = (f.cover * f.cover).toFixed(3)
    const text = f.text.toFixed(3)
    for (const el of parts.texts) el.style.opacity = text

    // Handoff: while the three.js book is up, the DOM book waits underneath (opacity 0, still in the
    // accessibility tree); during the crossfade it is fully there and only the canvas fades out.
    const gl = sceneReadyRef.current
    parts.scene.style.opacity = gl && f.skin >= 0.999 ? '0' : '1'
    show(glRef.current, gl ? f.skin : 0)

    show(hintRef.current, f.hint)
    show(openRef.current, f.openUi, true)
    show(skipRef.current, f.skipUi, true)

    sceneApiRef.current?.update(f)

    // Exit: the map page keeps zooming through and the stage dissolves, revealing the live map that the
    // next section holds underneath (see EXIT_SVH). Gone (and click-through) once the exit is done.
    const x = exitProgress(p)
    const stage = stageRef.current
    if (stage) {
      const fade = Math.min(1, x / 0.6)
      show(stage, 1 - fade * fade * (3 - 2 * fade))
      parts.scene.style.transform = x > 0 ? `scale(${(1 + 0.14 * x * x).toFixed(4)})` : ''
    }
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
      fitPages(stage)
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

  const coverText = useMemo<CoverText>(
    () => ({
      lang,
      title: t('cover.title'),
      byline: t('cover.byline'),
      place: t('cover.place'),
    }),
    [t, lang],
  )

  const openBook = () => {
    const st = triggerRef.current
    if (!st) return
    scrollToTarget(st.start + (st.end - st.start) * OPEN_PROGRESS * BOOK_END, { focus: greetingRef.current })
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
        <BookSpreads3D mapSlot={mapSlot} headingId={headingId} greetingRef={greetingRef} />

        <div ref={glRef} className="pointer-events-none absolute inset-0" style={{ opacity: 0, visibility: 'hidden' }}>
          {webgl && near ? (
            <Suspense fallback={null}>
              <BookScene coverText={coverText} onReady={onScene} className="absolute inset-0" />
            </Suspense>
          ) : null}
        </div>

        <div className="pho-book-ui">
          <p ref={hintRef} className="pho-caps text-[0.72rem] text-ink-soft" aria-hidden="true">
            {t('hint')}
          </p>
          <Actions
            onOpen={openBook}
            onSkip={() => skipPast(rootRef.current, ((stageRef.current?.offsetHeight ?? window.innerHeight) * EXIT_SVH) / 100)}
            openRef={openRef}
            skipRef={skipRef}
          />
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------------------------------ reduced motion */

function BookStatic({ id = 'book', mapSlot, className }: BookSectionProps) {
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
        mapSlot={mapSlot}
        headingId={headingId}
        greetingRef={greetingRef}
        narrow={narrow}
        spreadRef={spreadRef}
        actions={
          <Actions
            onOpen={() => spreadRef.current && scrollToTarget(spreadRef.current, { offset: -48, focus: greetingRef.current })}
            onSkip={() => skipPast(rootRef.current)}
          />
        }
      />
    </section>
  )
}

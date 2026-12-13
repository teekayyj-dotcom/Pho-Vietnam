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
 *   0.800–0.930  moderate zoom while the map page slides onto the live map's mainland (left of centre on
 *                desktop), measured in the next section (MapAlign, mapAlign.ts)
 *   0.830–0.960  the book around the printed map dissolves into the cream (`--trim`), then hold
 *
 * The section is TOTAL_SVH + 100svh tall (bookTimeline.ts): the book timeline runs over the first
 * SCROLL_SVH of scroll, then EXIT_SVH hands over to the next section, settled underneath: the live map
 * fades in under the printed one (journey-handoff, exit 0–0.4), then the stage fades out (EXIT_FADE).
 *
 * Works with or without Lenis (ScrollTrigger + native sticky). Reduced motion: stacked panels, no 3D.
 */
import { lazy, type ReactNode, Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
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
  BOOK_END,
  type Box,
  computeFrame,
  EXIT_FADE,
  EXIT_SVH,
  exitProgress,
  fallbackAlign,
  hingeZ,
  MARKS,
  type MapAlign,
  OPEN_PROGRESS,
  TOTAL_SVH,
  wrapTransform,
} from './bookTimeline'
import { applyIslandMorphs, type IslandMorph, liveMainland, measureIslandMorphs, printedMainland } from './mapAlign'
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
  /** The map page's caption: printed in with the texts, dissolved with the book (`trim`). */
  caption: HTMLElement | null
  /** The map page's panel, holding the printed map (`mapSlot`). */
  slot: HTMLElement | null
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
    texts: Array.from(stage.querySelectorAll<HTMLElement>('[data-book-text]:not(.pho-map-caption)')),
    caption: stage.querySelector<HTMLElement>('.pho-map-caption'),
    slot: stage.querySelector<HTMLElement>('[data-book-map-slot]'),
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
  // The map panel on its page (first flex child of the page body, which fills the page).
  let panel: Box = { x: 0, y: 0, w: pageW, h: pageH }
  const body = parts.slot?.parentElement
  if (parts.slot && body) {
    const bcs = getComputedStyle(body)
    const pcs = getComputedStyle(parts.slot)
    panel = { x: px(bcs.paddingLeft), y: px(bcs.paddingTop), w: px(pcs.width), h: px(pcs.height) }
  }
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
    panel,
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
const smoothstep = (t: number) => t * t * (3 - 2 * t)
/** Share of the exit over which the live map fades in under the stage (JourneySection `journey-handoff`). */
const LIVE_IN = 0.4
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

/** Overall progress (0–1 over TOTAL_SVH) from which the map alignment is read. */
const ALIGN_FROM = MARKS.mapZoom[0] * BOOK_END - 0.01

/** Measured boxes for the map handoff; `dirty` once the DOM they come from may have changed. */
interface AlignState {
  printed: Box | null
  target: Box | null
  /** Hoàng Sa / Trường Sa leaving the printed insets for their true position (desktop). */
  islands: IslandMorph[]
  dirty: boolean
}

/**
 * Size the printed map's SVG (book.css `.pho-print-map`). On a portrait stage the live map below is
 * portrait too (insets) and fills the stage, so the printed one is laid out at the stage's size, the very
 * same composition, and scaled down into its panel: insets and labels then coincide at the swap. On a
 * landscape stage the live map is landscape (islands in place) and the printed one keeps the panel's
 * portrait layout with insets; they hand over in the exit crossfade. Returns the display scale.
 */
function layoutPrintedMap(slot: HTMLElement | null, g: BookGeometry): number {
  if (!slot) return 1
  const replica = g.stageH > g.stageW && g.panel.w > 0 && g.panel.h > 0
  const r = replica ? Math.min(g.panel.w / g.stageW, g.panel.h / g.stageH) : 1
  if (replica) {
    slot.style.setProperty('--print-w', `${g.stageW}px`)
    slot.style.setProperty('--print-h', `${g.stageH}px`)
    slot.style.setProperty('--print-r', r.toFixed(5))
  } else {
    for (const v of ['--print-w', '--print-h', '--print-r']) slot.style.removeProperty(v)
  }
  return r
}

/** The measured alignment, or the centred fallback until both maps are measured. */
function alignOf({ printed, target }: AlignState, g: BookGeometry): MapAlign {
  return printed && target ? { printed, target } : fallbackAlign(g, printed ?? g.panel)
}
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
  const alignRef = useRef<AlignState>({ printed: null, target: null, islands: [], dirty: true })
  /** Display scale of the printed map's SVG in its panel (layoutPrintedMap). */
  const printRef = useRef(1)
  const progressRef = useRef({ p: 0 })
  const triggerRef = useRef<ScrollTrigger | null>(null)
  const sceneApiRef = useRef<BookSceneApi | null>(null)
  const sceneReadyRef = useRef(false)

  const [webgl] = useState(() => typeof document !== 'undefined' && supportsWebGL())
  const near = useNearViewport(rootRef, '120% 0px')

  /** Re-measure the printed and the live mainland when stale (reads only: called before any write of a frame). */
  const refreshAlign = useCallback(() => {
    const st = alignRef.current
    const parts = partsRef.current
    const g = geoRef.current
    const stage = stageRef.current
    if (!st.dirty || !parts || !g || !stage) return
    st.dirty = false
    st.printed = parts.slot ? printedMainland(parts.slot, g.panel, printRef.current) : null
    st.target = liveMainland(stage)
    // Measured with the islands at rest in their insets (getBBox ignores the CSS transforms of the morph).
    st.islands = measureIslandMorphs(parts.slot)
  }, [])

  /** Apply the current frame to the DOM book, the UI and the three.js book. */
  const draw = useCallback(() => {
    const parts = partsRef.current
    const g = geoRef.current
    if (!parts || !g) return
    const p = progressRef.current.p
    if (p >= ALIGN_FROM && p < 1) refreshAlign()
    const f: BookFrame = computeFrame(Math.min(1, p / BOOK_END), g, alignOf(alignRef.current, g))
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
    parts.shadowLeft.style.opacity = (f.cover * f.cover * f.trim).toFixed(3)
    const text = f.text.toFixed(3)
    for (const el of parts.texts) el.style.setProperty('opacity', text)
    if (parts.caption) parts.caption.style.opacity = (f.text * f.trim).toFixed(3)
    // The printed map's labels, pins and strokes reach the live map's screen size as the maps meet (book.css).
    parts.slot?.style.setProperty('--print', (f.print / printRef.current).toFixed(4))
    // While the book dissolves around it, the archipelagos leave their insets for their true position.
    // Their labels give way to the live map's own while it fades in (exit 0–LIVE_IN), a crossfade, not a stack.
    applyIslandMorphs(alignRef.current.islands, smoothstep(1 - f.trim), 1 - clamp01(exitProgress(p) / LIVE_IN))

    // Handoff: while the three.js book is up, the DOM book waits underneath (opacity 0, still in the
    // accessibility tree); during the crossfade it is fully there and only the canvas fades out.
    const gl = sceneReadyRef.current
    parts.scene.style.opacity = gl && f.skin >= 0.999 ? '0' : '1'
    show(glRef.current, gl ? f.skin : 0)

    show(hintRef.current, f.hint)
    show(openRef.current, f.openUi, true)
    show(skipRef.current, f.skipUi, true)

    sceneApiRef.current?.update(f)

    // Exit (see EXIT_SVH): the printed map holds still, exactly on the live map's mainland. The stage turns
    // see-through (only the printed map is left on it; the next section's cream is underneath), the live map
    // fades in under it, then the stage fades out. Click-through from the start of the exit.
    const x = exitProgress(p)
    const stage = stageRef.current
    if (stage) {
      stage.style.setProperty('--trim', f.trim.toFixed(3))
      stage.style.backgroundColor = x > 0 ? 'transparent' : ''
      stage.style.pointerEvents = x > 0 ? 'none' : ''
      show(stage, 1 - smoothstep(clamp01((x - EXIT_FADE[0]) / (EXIT_FADE[1] - EXIT_FADE[0]))))
    }
  }, [refreshAlign])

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
      alignRef.current.dirty = true
      printRef.current = layoutPrintedMap(parts.slot, g)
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

  // The alignment goes stale when either map (re)renders or moves: the printed one in the slot (lazy load,
  // resize), the live one in the next section (lazy load, its camera), or any layout change
  // (ScrollTrigger refresh). While the handoff is on screen, redraw with fresh boxes.
  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    let raf = 0
    const stale = () => {
      alignRef.current.dirty = true
      const p = progressRef.current.p
      if (!raf && p >= ALIGN_FROM && p < 1) {
        raf = requestAnimationFrame(() => {
          raf = 0
          draw()
        })
      }
    }
    const watch = { subtree: true, childList: true, attributes: true, attributeFilter: ['transform', 'viewBox'] }
    const mo = new MutationObserver(stale)
    const slot = stage.querySelector('[data-book-map-slot]')
    if (slot) mo.observe(slot, watch)
    const journey = document.getElementById('journey')
    if (journey) mo.observe(journey, watch)
    ScrollTrigger.addEventListener('refresh', stale)
    return () => {
      mo.disconnect()
      ScrollTrigger.removeEventListener('refresh', stale)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [draw])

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

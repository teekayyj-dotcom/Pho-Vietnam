/**
 * The DOM book: the printed book's own pages (docs/references/Assest/Bìa Sách Demo (1).pdf), page for page.
 *
 * - `BookSpreads3D`: the CSS 3D book after the CodePen technique (book-flow-research §4b): a back board, a
 *   page block with a visible edge, the front cover as a two-sided leaf (outside: the cover, inside: spread 1
 *   left page), the turning page (spread 1 right / spread 2 left) and spread 2 right under it.
 *   It is driven entirely by BookSection (styles written per frame), and doubles as the no-WebGL book.
 * - `BookPanels`: reduced motion, the same pages as flat stacked panels.
 *
 * The pages are the PDF's spreads cut at the gutter (PDF p.2 = spread 1, p.3 = spread 2), so a picture that
 * runs across the gutter lines up once the book lies open. Their text is in the pictures; each page carries
 * a description (alt), and spread 1 a heading for readers.
 *
 * DOM order = reading order: cover → spread 1 → spread 2.
 */
import type { ReactNode, Ref } from 'react'
import { useTranslation } from 'react-i18next'

import coverFront from '@/assets/book/cover-front.jpg'
import spread1Left from '@/assets/book/spread-1-left.jpg'
import spread1Right from '@/assets/book/spread-1-right.jpg'
import spread2Left from '@/assets/book/spread-2-left.jpg'
import spread2Right from '@/assets/book/spread-2-right.jpg'

import './book.css'

/** Pixel size of every page picture (and of the cover): the PDF page, 1.1 : 1. */
const PAGE_PX = { w: 1300, h: 1181 } as const

/* ------------------------------------------------------------------------------ cover */

export function CoverFace({ headingId }: { headingId?: string }) {
  const { t } = useTranslation('book')
  return (
    <div className="pho-cover">
      {/* The printed front cover: its own title and logo, so the heading is for readers only. */}
      <img
        className="is-art"
        src={coverFront}
        alt={t('cover.artAlt')}
        width={PAGE_PX.w}
        height={PAGE_PX.h}
        decoding="async"
      />
      <h2 id={headingId} className="sr-only">
        {t('cover.title')}
      </h2>
    </div>
  )
}

/* ------------------------------------------------------------------------------ pages */

interface PageProps {
  spine: 'left' | 'right'
  className?: string
}

/** One printed page: the picture fills it (`data-book-text`: it prints in with the page, see BookSection). */
function PhotoPage({ spine, src, alt, children }: PageProps & { src: string; alt: string; children?: ReactNode }) {
  return (
    <div className="pho-page pho-photo-page" data-spine={spine}>
      <img data-book-text="" src={src} alt={alt} width={PAGE_PX.w} height={PAGE_PX.h} decoding="async" />
      {children}
    </div>
  )
}

/** Spread 1, left: on the inside of the front cover. */
export function Spread1LeftPage({ spine }: PageProps) {
  const { t } = useTranslation('book')
  return <PhotoPage spine={spine} src={spread1Left} alt={t('spreads.one.left')} />
}

/** Spread 1, right: the title page. Its heading is where "Open the book" moves the focus. */
export function Spread1RightPage({ spine, headingRef }: PageProps & { headingRef?: Ref<HTMLHeadingElement> }) {
  const { t } = useTranslation('book')
  return (
    <PhotoPage spine={spine} src={spread1Right} alt={t('spreads.one.right')}>
      <h3 ref={headingRef} tabIndex={-1} className="sr-only">
        {t('spreads.one.title')}
      </h3>
    </PhotoPage>
  )
}

/** Spread 2, left (the back of the turning page). */
export function Spread2LeftPage({ spine }: PageProps) {
  const { t } = useTranslation('book')
  return <PhotoPage spine={spine} src={spread2Left} alt={t('spreads.two.left')} />
}

/** Spread 2, right (under the turning page). */
export function Spread2RightPage({ spine }: PageProps) {
  const { t } = useTranslation('book')
  return <PhotoPage spine={spine} src={spread2Right} alt={t('spreads.two.right')} />
}

/* ------------------------------------------------------------------------------ 3D book */

export interface BookSpreadsProps {
  headingId: string
  greetingRef?: Ref<HTMLHeadingElement>
}

/**
 * Styles of `[data-book=…]` parts are written per frame by BookSection: wrap (pose), cover (hinge + angle),
 * leaf (turn), under (page lift), shade-*, shadow-left; `[data-book-text]` opacity.
 */
export function BookSpreads3D({ headingId, greetingRef }: BookSpreadsProps) {
  return (
    <div className="pho-book-scene" data-book="scene">
      <div className="pho-book-wrap" data-book="wrap">
        <div className="pho-book-shadow is-right" aria-hidden="true" />
        <div className="pho-book-shadow is-left" data-book="shadow-left" aria-hidden="true" />

        <div className="pho-book-board" data-book="board" aria-hidden="true">
          <span className="pho-book-edge" data-book="board-edge" />
        </div>
        <div className="pho-book-block-edge" data-book="block-edge" aria-hidden="true" />

        {/* Front cover: outside = the cover, inside = spread 1, left page. */}
        <div className="pho-book-cover" data-book="cover">
          <div className="pho-book-face is-front">
            <CoverFace headingId={headingId} />
            <span className="pho-book-shade" data-book="shade-cover-front" aria-hidden="true" />
          </div>
          <div className="pho-book-face is-back">
            <div className="pho-book-endpaper">
              <Spread1LeftPage spine="right" />
            </div>
            <span className="pho-book-shade" data-side="left" data-book="shade-cover-back" aria-hidden="true" />
          </div>
          <span className="pho-book-edge" aria-hidden="true" />
        </div>

        {/* The turning page: spread 1, right / spread 2, left. */}
        <div className="pho-book-leaf" data-book="leaf">
          <div className="pho-book-face is-front">
            <Spread1RightPage spine="left" headingRef={greetingRef} />
            <span className="pho-book-shade" data-book="shade-leaf-front" aria-hidden="true" />
          </div>
          <div className="pho-book-face is-back">
            <Spread2LeftPage spine="right" />
            <span className="pho-book-shade" data-side="left" data-book="shade-leaf-back" aria-hidden="true" />
          </div>
        </div>

        {/* Under the leaf: spread 2, right. */}
        <div className="pho-book-under" data-book="under">
          <div className="pho-book-face">
            <Spread2RightPage spine="left" />
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------------------ reduced motion */

export interface BookPanelsProps extends BookSpreadsProps {
  narrow: boolean
  actions: ReactNode
  spreadRef?: Ref<HTMLDivElement>
}

/** Reduced motion: the cover, then spread 1, then spread 2 as plain panels (BookSection fades them in). */
export function BookPanels({ headingId, greetingRef, narrow, actions, spreadRef }: BookPanelsProps) {
  return (
    <div className="pho-book-flat flex flex-col items-center gap-14" data-narrow={narrow || undefined}>
      <div data-book-panel="" className="flex flex-col items-center gap-8">
        <div className="pho-flat-cover">
          <CoverFace headingId={headingId} />
        </div>
        {actions}
      </div>
      <div data-book-panel="" ref={spreadRef} className="pho-flat-spread">
        <Spread1LeftPage spine="right" />
        <Spread1RightPage spine="left" headingRef={greetingRef} />
      </div>
      <div data-book-panel="" className="pho-flat-spread">
        <Spread2LeftPage spine="right" />
        <Spread2RightPage spine="left" />
      </div>
    </div>
  )
}

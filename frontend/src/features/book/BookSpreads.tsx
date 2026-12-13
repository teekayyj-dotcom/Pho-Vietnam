/**
 * The DOM book: real text in every language (content-flow §2 steps 2–4).
 *
 * - `BookSpreads3D`: the CSS 3D book after the CodePen technique (book-flow-research §4b): a back board, a
 *   page block with a visible edge, the front cover as a two-sided leaf (outside: the CSS cover, inside: the
 *   endpaper = spread 1 left page), the turning page (greeting / bridge) and the map page under it.
 *   It is driven entirely by BookSection (styles written per frame), and doubles as the no-WebGL book.
 * - `BookPanels`: reduced motion, the same pages as flat stacked panels.
 *
 * DOM order = reading order: cover → (inside cover, decorative) → greeting → bridge → map.
 */
import type { ReactNode, Ref } from 'react'
import { useTranslation } from 'react-i18next'

import chefPhoto from '@/assets/people/chef-quan.jpg'
import ribbonWave from '@/assets/identity/ribbon-wave.png'
import { BrandLockup } from '@/components/brand'
import { parseLangRuns } from '@/lib/text'
import { cn } from '@/lib/utils'

import './book.css'

/** Locale strings may mark Vietnamese names with `<vi>…</vi>` (see `parseLangRuns`). */
function LangText({ text }: { text: string }) {
  return (
    <>
      {parseLangRuns(text).map((run, i) =>
        run.lang ? (
          <span key={i} lang={run.lang}>
            {run.text}
          </span>
        ) : (
          run.text
        ),
      )}
    </>
  )
}

/* ------------------------------------------------------------------------------ cover */

export function CoverFace({ headingId }: { headingId?: string }) {
  const { t } = useTranslation('book')
  return (
    <div className="pho-cover">
      <img className="is-ribbon" src={ribbonWave} alt="" aria-hidden="true" width={758} height={286} decoding="async" />
      <span className="is-frame" aria-hidden="true" />
      <BrandLockup variant="stage" decorative className="is-logo w-[50cqw] max-w-none" />
      <h2 id={headingId} className="is-title text-balance">
        {t('cover.title')}
      </h2>
      <div className="is-oval">
        <img src={chefPhoto} alt={t('cover.photoAlt')} width={745} height={745} decoding="async" />
      </div>
      <p className="is-byline">{t('cover.byline')}</p>
      <p className="is-place pho-caps">{t('cover.place')}</p>
    </div>
  )
}

/* ------------------------------------------------------------------------------ pages */

interface PageProps {
  spine: 'left' | 'right'
  className?: string
}

/** Spread 1, left: the inside front cover ("Bìa trong trước"): the title again and the bowl photo (A01, to come). */
export function InsideCoverPage({ spine }: PageProps) {
  const { t } = useTranslation('book')
  return (
    <div className="pho-page" data-spine={spine} aria-hidden="true">
      <div className="pho-page-body pho-inside" data-book-fit="">
        <div data-book-text="" className="flex w-full flex-1 flex-col items-center gap-[0.9em]">
          <p className="is-title">{t('cover.title')}</p>
          {/* Placeholder for photo A01 (a freshly served bowl, portrait), until it arrives. */}
          <div className="is-photo" />
        </div>
      </div>
    </div>
  )
}

/** Spread 1, right: "Lời chào" (book p.01), in full. */
export function GreetingPage({ spine, headingRef }: PageProps & { headingRef?: Ref<HTMLHeadingElement> }) {
  const { t } = useTranslation('book')
  return (
    <div className="pho-page" data-spine={spine}>
      <div className="pho-page-body pho-greeting" data-book-fit="">
        <div data-book-text="">
          <h3 ref={headingRef} tabIndex={-1}>
            {t('greeting.title')}
          </h3>
          <p>{t('greeting.salutation')}</p>
          <p>
            <LangText text={t('greeting.p1')} />
          </p>
          <p>
            <LangText text={t('greeting.p2')} />
          </p>
          <p>
            <LangText text={t('greeting.p3')} />
          </p>
          <p className="is-motto">{t('greeting.motto')}</p>
          <p>
            <LangText text={t('greeting.closing')} />
          </p>
        </div>
      </div>
    </div>
  )
}

/** Spread 2, left: the bridge (book p.02 and p.08). */
export function BridgePage({ spine }: PageProps) {
  const { t } = useTranslation('book')
  return (
    <div className="pho-page" data-spine={spine}>
      <div className="pho-page-body pho-bridge" data-book-fit="">
        <p data-book-text="" className="is-lead">
          <LangText text={t('bridge.line1')} />
        </p>
        <span data-book-text="" className="is-rule" aria-hidden="true" />
        <p data-book-text="" className="is-body">
          <LangText text={t('bridge.line2')} />
        </p>
      </div>
    </div>
  )
}

/**
 * Spread 2, right: the "printed map". `mapSlot` replaces the placeholder panel (the lead slots in the static
 * map later). The page carries `id="book-map-page"` / `data-book-map-page` for the FLIP handoff to the live map.
 */
export function MapPage({ spine, mapSlot }: PageProps & { mapSlot?: ReactNode }) {
  const { t } = useTranslation('book')
  return (
    <div className="pho-page" data-spine={spine} id="book-map-page" data-book-map-page="">
      <div className="pho-page-body pho-map-page">
        <div className="pho-map-panel" data-book-map-slot="">
          {mapSlot}
        </div>
        <p data-book-text="" className="pho-map-caption pho-caps">
          {t('map.caption')}
        </p>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------------------ 3D book */

export interface BookSpreadsProps {
  mapSlot?: ReactNode
  headingId: string
  greetingRef?: Ref<HTMLHeadingElement>
}

/**
 * Styles of `[data-book=…]` parts are written per frame by BookSection: wrap (pose), cover (hinge + angle),
 * leaf (turn), under (map page lift), shade-*, shadow-left; `[data-book-text]` opacity.
 */
export function BookSpreads3D({ mapSlot, headingId, greetingRef }: BookSpreadsProps) {
  return (
    <div className="pho-book-scene" data-book="scene">
      <div className="pho-book-wrap" data-book="wrap">
        <div className="pho-book-shadow is-right" aria-hidden="true" />
        <div className="pho-book-shadow is-left" data-book="shadow-left" aria-hidden="true" />

        <div className="pho-book-board" data-book="board" aria-hidden="true">
          <span className="pho-book-edge" data-book="board-edge" />
        </div>
        <div className="pho-book-block-edge" data-book="block-edge" aria-hidden="true" />

        {/* Front cover: outside = the cover, inside = the endpaper (spread 1, left page). */}
        <div className="pho-book-cover" data-book="cover">
          <div className="pho-book-face is-front">
            <CoverFace headingId={headingId} />
            <span className="pho-book-shade" data-book="shade-cover-front" aria-hidden="true" />
          </div>
          <div className="pho-book-face is-back">
            <div className="pho-book-endpaper">
              <InsideCoverPage spine="right" />
            </div>
            <span className="pho-book-shade" data-side="left" data-book="shade-cover-back" aria-hidden="true" />
          </div>
          <span className="pho-book-edge" aria-hidden="true" />
        </div>

        {/* The turning page: greeting (spread 1, right) / bridge (spread 2, left). */}
        <div className="pho-book-leaf" data-book="leaf">
          <div className="pho-book-face is-front">
            <GreetingPage spine="left" headingRef={greetingRef} />
            <span className="pho-book-shade" data-book="shade-leaf-front" aria-hidden="true" />
          </div>
          <div className="pho-book-face is-back">
            <BridgePage spine="right" />
            <span className="pho-book-shade" data-side="left" data-book="shade-leaf-back" aria-hidden="true" />
          </div>
        </div>

        {/* Under the leaf: spread 2, right (the map page). */}
        <div className="pho-book-under" data-book="under">
          <div className="pho-book-face">
            <MapPage spine="left" mapSlot={mapSlot} />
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
export function BookPanels({ mapSlot, headingId, greetingRef, narrow, actions, spreadRef }: BookPanelsProps) {
  return (
    <div className="pho-book-flat flex flex-col items-center gap-14" data-narrow={narrow || undefined}>
      <div data-book-panel="" className="flex flex-col items-center gap-8">
        <div className="pho-flat-cover">
          <CoverFace headingId={headingId} />
        </div>
        {actions}
      </div>
      <div data-book-panel="" ref={spreadRef} className={cn('pho-flat-spread')}>
        <InsideCoverPage spine="right" />
        <GreetingPage spine="left" headingRef={greetingRef} />
      </div>
      <div data-book-panel="" className="pho-flat-spread">
        <BridgePage spine="right" />
        <MapPage spine="left" mapSlot={mapSlot} />
      </div>
    </div>
  )
}

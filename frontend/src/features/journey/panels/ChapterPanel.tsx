import { Landmark, MapPin } from 'lucide-react'
import { useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import type { Dish } from '@/content'
import { getDishPhoto } from '@/content/dishPhotos'
import { EASE, gsap, useGSAP } from '@/lib/gsap'
import { prefersReducedMotion } from '@/lib/motion'
import { cn } from '@/lib/utils'

import { DishPlaceholder } from './DishPlaceholder'
import { LangRuns } from './LangRuns'
import { useScrollFade } from './useScrollFade'

export type ChapterPanelLayout = 'side' | 'sheet'

export interface ChapterPanelProps {
  dish: Dish
  /** 0-based position in the journey; shown as "03 / 09". */
  index: number
  /** Number of chapters (9). */
  total: number
  /** Enter when it turns true, exit (and become inert, hidden) when it turns false. */
  active: boolean
  /**
   * `side`: desktop card for the right of the map; fills its container's width (give it ~24–26rem)
   * and never grows past the container's height (give the container a height, e.g. 100svh minus the header).
   * `sheet`: mobile bottom sheet, full width, at most 45svh tall, rounded top edge, safe-area padding.
   */
  layout: ChapterPanelLayout
  className?: string
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Displayed widths for the `sizes` attribute (side: the ~26rem card; sheet: the thumbnail). */
const SIZES: Record<ChapterPanelLayout, string> = { side: '26rem', sheet: '7rem' }

/**
 * One journey chapter (content-flow §5): photo (or identity placeholder), "03 / 09", dish name, place,
 * heritage note where true, and the story. Presentational: the journey driver decides which one is
 * `active` and where it sits. Its own surface (cream card, hairline, soft shadow) is included.
 *
 * Motion: enter = rise and fade, the photo unmasks upward while it settles from a slight zoom, the text
 * follows in a short stagger (placeholder line art draws). Exit = a quick fade up. Reduced motion: a plain
 * cross-fade. The story box scrolls on its own only when its text overflows (see useScrollFade).
 */
export function ChapterPanel({ dish, index, total, active, layout, className }: ChapterPanelProps) {
  const { t } = useTranslation(['dishes', 'map'])
  const rootRef = useRef<HTMLElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const tlRef = useRef<gsap.core.Timeline | null>(null)
  const mounted = useRef(false)
  const fade = useScrollFade(scrollRef, layout)
  const titleId = useId()

  const key = dish.id as 'pho-ha-noi'
  const name = t(`dishes:${key}.name`)
  const place = t(`dishes:${key}.place`)
  /** The client's one-line subtitle; only some dishes have one. */
  const tagline = t(`dishes:${key}.tagline`, { defaultValue: '' })
  const story = t(`dishes:${key}.story`)
  const photoAlt = t(`dishes:${key}.photoAlt`)
  const photo = getDishPhoto(dish.id)
  const number = pad(index + 1)
  const sheet = layout === 'sheet'

  useGSAP(
    () => {
      const root = rootRef.current
      if (!root) return
      const q = gsap.utils.selector(root)
      const reduce = prefersReducedMotion()
      const first = !mounted.current
      mounted.current = true
      tlRef.current?.kill()

      if (!active) {
        if (first) gsap.set(root, { autoAlpha: 0 })
        else
          tlRef.current = gsap
            .timeline()
            .to(root, { autoAlpha: 0, y: reduce ? 0 : -12, duration: reduce ? 0.2 : 0.4, ease: 'power1.in' })
        return
      }

      const tl = gsap.timeline({ defaults: { ease: EASE.reveal } })
      if (reduce) {
        tl.fromTo(root, { autoAlpha: 0, y: 0 }, { autoAlpha: 1, duration: 0.3 })
      } else {
        tl.fromTo(root, { autoAlpha: 0, y: sheet ? 32 : 24 }, { autoAlpha: 1, y: 0, duration: 0.7 }, 0)
          .fromTo(
            q('[data-photo]'),
            { clipPath: 'inset(100% 0% 0% 0%)' },
            { clipPath: 'inset(0% 0% 0% 0%)', duration: 1, ease: 'power2.inOut' },
            0.05,
          )
          .fromTo(q('[data-photo-media]'), { scale: 1.12 }, { scale: 1, duration: 1.5, ease: 'power2.out' }, 0.05)
          .fromTo(q('[data-reveal]'), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.07 }, 0.25)
        const lines = q('[data-draw]')
        if (lines.length)
          tl.fromTo(lines, { drawSVG: '0% 0%' }, { drawSVG: '0% 100%', duration: 1.4, stagger: 0.04, ease: 'power1.inOut' }, 0.4)
      }
      tlRef.current = tl
    },
    { scope: rootRef, dependencies: [active, dish.id, sheet] },
  )

  const media = photo ? (
    <img
      data-photo-media
      src={photo.src}
      srcSet={photo.srcSet}
      sizes={SIZES[layout]}
      width={photo.width}
      height={photo.height}
      alt={photoAlt}
      loading="lazy"
      decoding="async"
      className="size-full object-cover"
    />
  ) : (
    <div data-photo-media className="size-full">
      <DishPlaceholder number={number} />
    </div>
  )

  const kicker = (
    <p data-reveal className="flex items-center gap-3 text-xs font-medium tracking-[0.08em] tabular-nums">
      <span className="text-gold-deep">
        <span className="font-bold">{number}</span>
        <span className="text-ink-soft"> / {pad(total)}</span>
      </span>
      <span aria-hidden="true" className="h-px flex-1 bg-linear-to-r from-gold-deep/40 to-transparent" />
    </p>
  )

  const heading = (
    <h3
      id={titleId}
      data-reveal
      lang="vi"
      className={cn(
        'font-display font-bold text-balance text-teal-deep',
        // Size and leading together: twMerge drops a `leading-*` that precedes a `text-[size]`.
        sheet ? 'mt-1.5 text-[1.375rem] leading-[1.15]' : 'mt-3 text-[clamp(1.625rem,2.1vw,2.125rem)] leading-[1.15]',
      )}
    >
      {name}
    </h3>
  )

  const placeLine = (
    <>
      {tagline ? (
        <p
          data-reveal
          className={cn(
            'font-display font-medium text-gold-deep italic',
            sheet ? 'mt-1 text-sm leading-[1.4]' : 'mt-1.5 text-base leading-[1.45]',
          )}
        >
          {tagline}
        </p>
      ) : null}
      <p data-reveal className={cn('flex gap-1.5 text-ink-soft', sheet ? 'mt-1 text-xs leading-[1.5]' : 'mt-2 text-sm leading-[1.55]')}>
      <MapPin aria-hidden="true" className="mt-[0.2em] size-[1.1em] shrink-0 text-gold-deep" strokeWidth={1.75} />
      <span>
        <LangRuns text={place} />
      </span>
    </p>
    </>
  )

  const heritage =
    dish.heritage === 'national-ich' ? (
      <p
        data-reveal
        className={cn(
          'inline-flex max-w-full items-start gap-2 rounded-2xl border border-gold-deep/25 bg-gold-pale/60 font-medium text-teal-deep',
          sheet ? 'mt-2 px-2.5 py-1 text-[0.6875rem] leading-[1.45]' : 'mt-4 px-3 py-1.5 text-xs leading-[1.5]',
        )}
      >
        <Landmark aria-hidden="true" className="mt-[0.15em] size-[1.15em] shrink-0 text-gold-deep" strokeWidth={1.75} />
        <span>{t('map:heritage.nationalIch')}</span>
      </p>
    ) : null

  const storyBlock = (
    <div
      data-reveal
      className={cn(
        'border-t border-ink/10 text-ink',
        sheet ? 'mt-4 space-y-2.5 pt-3 text-sm leading-[1.65]' : 'mt-5 space-y-3 pt-4 text-[0.9375rem] leading-[1.7]',
      )}
    >
      {story
        .split(/\n+/u)
        .filter(Boolean)
        .map((para, i) => (
          <p key={i}>
            <LangRuns text={para} />
          </p>
        ))}
    </div>
  )

  const scrollProps = {
    ref: scrollRef,
    'data-lenis-prevent': fade.overflows || undefined,
    tabIndex: fade.overflows ? 0 : undefined,
    style: !fade.atEnd
      ? { maskImage: 'linear-gradient(to bottom, #000 82%, transparent)', WebkitMaskImage: 'linear-gradient(to bottom, #000 82%, transparent)' }
      : undefined,
  }

  return (
    <article
      ref={rootRef}
      aria-labelledby={titleId}
      inert={!active}
      data-chapter={dish.id}
      data-layout={layout}
      className={cn(
        'flex min-h-0 w-full flex-col overflow-hidden border border-ink/10 bg-cream text-ink',
        sheet
          ? 'max-h-[45svh] rounded-t-2xl border-b-0 shadow-[0_-8px_24px_rgb(11_53_64/0.08)]'
          : 'max-h-full rounded-xl shadow-[0_8px_24px_rgb(11_53_64/0.06)]',
        className,
      )}
    >
      {sheet ? (
        <div
          {...scrollProps}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] outline-none focus-visible:ring-2 focus-visible:ring-teal-deep focus-visible:ring-inset"
        >
          <div>
            <div className="flex items-center gap-4">
              <figure
                data-photo
                className="relative aspect-[4/5] w-[6.5rem] shrink-0 overflow-hidden rounded-lg bg-sand-light"
              >
                {media}
              </figure>
              <div className="min-w-0 flex-1">
                {kicker}
                {heading}
                {placeLine}
                {heritage}
              </div>
            </div>
            {storyBlock}
          </div>
        </div>
      ) : (
        <>
          <figure
            data-photo
            className="relative aspect-[3/2] max-h-[34svh] w-full [@media(max-height:820px)]:max-h-[24svh] shrink-0 overflow-hidden bg-sand-light"
          >
            {media}
            <span aria-hidden="true" className="pointer-events-none absolute inset-0 shadow-[inset_0_-1px_0_rgb(11_53_64/0.08)]" />
          </figure>
          <div
            {...scrollProps}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-5 pb-6 outline-none focus-visible:ring-2 focus-visible:ring-teal-deep focus-visible:ring-inset"
          >
            <div>
              {kicker}
              {heading}
              {placeLine}
              {heritage}
              {storyBlock}
            </div>
          </div>
        </>
      )}
    </article>
  )
}

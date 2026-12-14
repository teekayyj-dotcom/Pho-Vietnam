import { CornerDownRight, Landmark, MapPin } from 'lucide-react'
import { Suspense, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type DishId, getDish } from '@/content/dishes'
import { getDishPhoto } from '@/content/dishPhotos'
import { DishPlaceholder } from '@/features/journey/panels/DishPlaceholder'
import { LangRuns } from '@/features/journey/panels/LangRuns'
import { EASE, gsap } from '@/lib/gsap'
import { prefersReducedMotion } from '@/lib/motion'
import { cn } from '@/lib/utils'

import { TERRAIN_STOPS, type TerrainStop } from '../contract'
import { LINEAGE, preloadPhoto, SHORT_NAME, toPanelLang, UI } from './dish/labels'

/*
 * Dish panel for the /dev/terrain tour: a frosted ink column on the left of the map. Stop kicker
 * ("02 · HÀ NỘI") with the stop's dishes as a sub-progress row, the dish photo, the name (Montserrat),
 * the client's tagline (script), the place and the short summary. Text comes from the `dishes` namespace
 * in the current i18next language (the dev page has no :lang param; i18next falls back to 'en').
 *
 * Motion: enter = slide in from the left and fade, the content rising in a short stagger. A dish change
 * fades the old content up and out, waits for the next photo (≤ 0.6 s), then eases the height and rises
 * the new content in. dishId null = the whole panel fades out. Reduced motion: opacity only, instant swap.
 */

export interface DishPanelProps {
  /** Current dish; null = overview (panel hidden). */
  dishId: DishId | null
  /** Stop of the current dish (e.g. 'ha-noi'), to show the stop's other dishes as sub-progress. */
  stopId: string | null
  className?: string
}

/** Displayed photo width: the panel is min(400px, 32vw) minus its 1.5rem side padding. */
const PHOTO_SIZES = '(max-width: 1250px) 28vw, 352px'

const pad2 = (n: number) => String(n).padStart(2, '0')

function resolveStop(stopId: string | null, dishId: DishId): { stop: TerrainStop; index: number } | null {
  let index = stopId ? TERRAIN_STOPS.findIndex((s) => s.id === stopId) : -1
  if (index < 0) index = TERRAIN_STOPS.findIndex((s) => s.dishIds.includes(dishId))
  return index < 0 ? null : { stop: TERRAIN_STOPS[index], index }
}

interface Shown {
  dishId: DishId
  stopId: string | null
}

interface View {
  shown: Shown | null
  /** Bumped on every change the layout effect must animate. */
  rev: number
  mode: 'none' | 'enter' | 'swap'
  /** Swap only: the stop changed too, so the kicker and progress row swap with the content. */
  stopChanged?: boolean
  /** Swap only: body height before the swap, eased to the new height. */
  fromHeight?: number
}

export function DishPanel(props: DishPanelProps) {
  // The `dishes` namespace loads lazily: suspend here, not the page around the map.
  return (
    <Suspense fallback={null}>
      <DishPanelBody {...props} />
    </Suspense>
  )
}

function DishPanelBody({ dishId, stopId, className }: DishPanelProps) {
  const { t, i18n } = useTranslation(['dishes', 'map'])
  const ui = UI[toPanelLang(i18n.resolvedLanguage ?? i18n.language)]
  const isThai = toPanelLang(i18n.resolvedLanguage ?? i18n.language) === 'th'
  const titleId = useId()

  const [view, setView] = useState<View>(() => ({ shown: dishId ? { dishId, stopId } : null, rev: 0, mode: 'none' }))
  const rootRef = useRef<HTMLElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  /** Whether the panel is shown (or fading in), as opposed to hidden or fading out. */
  const visibleRef = useRef(false)
  const viewRef = useRef(view)
  const tokenRef = useRef(0)
  const rootTween = useRef<gsap.core.Tween | null>(null)
  const outTween = useRef<gsap.core.Tween | null>(null)
  const inTl = useRef<gsap.core.Timeline | null>(null)

  useLayoutEffect(() => {
    viewRef.current = view
  }, [view])

  // Hidden until the first enter (before paint: no flash of an empty card).
  useLayoutEffect(() => {
    if (rootRef.current) gsap.set(rootRef.current, { autoAlpha: 0 })
  }, [])

  useEffect(
    () => () => {
      rootTween.current?.kill()
      outTween.current?.kill()
      inTl.current?.kill()
    },
    [],
  )

  // Props → what to show and how to get there.
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return
    const reduce = prefersReducedMotion()
    const token = ++tokenRef.current
    outTween.current?.kill()

    if (!dishId) {
      if (!visibleRef.current) return
      visibleRef.current = false
      inTl.current?.kill()
      rootTween.current?.kill()
      rootTween.current = gsap.to(root, {
        autoAlpha: 0,
        x: reduce ? 0 : -16,
        duration: reduce ? 0.2 : 0.45,
        ease: 'power1.in',
      })
      return
    }

    const next: Shown = { dishId, stopId }
    const current = viewRef.current.shown
    /** Commit a change on the next microtask, unless a newer prop change superseded it. */
    const commit = (change: Omit<View, 'rev' | 'shown'>) =>
      void Promise.resolve().then(() => {
        if (token === tokenRef.current) setView((v) => ({ ...change, shown: next, rev: v.rev + 1 }))
      })

    if (!visibleRef.current) {
      visibleRef.current = true
      commit({ mode: 'enter' })
      return
    }
    if (current && current.dishId === dishId && current.stopId === stopId) {
      // Back to the dish still on screen before a swap committed: bring its content back.
      const q = gsap.utils.selector(root)
      gsap.to([...q('[data-reveal]'), ...q('[data-stop]')], { autoAlpha: 1, y: 0, duration: reduce ? 0 : 0.3, overwrite: true })
      return
    }

    const stopChanged =
      !current || resolveStop(current.stopId, current.dishId)?.stop.id !== resolveStop(stopId, dishId)?.stop.id
    if (reduce) {
      commit({ mode: 'none' })
      return
    }

    // Old content out while the next photo loads; swap once both are done.
    inTl.current?.kill()
    const q = gsap.utils.selector(root)
    const targets = [...q('[data-reveal]'), ...(stopChanged ? q('[data-stop]') : [])]
    // Resolves on the tween's end, or after 0.35 s of wall time when a heavy WebGL frame rate slows GSAP's clock.
    const faded = new Promise<void>((resolve) => {
      window.setTimeout(resolve, 350)
      outTween.current = gsap.to(targets, {
        autoAlpha: 0,
        y: -8,
        duration: 0.24,
        stagger: 0.025,
        ease: 'power1.in',
        onComplete: resolve,
      })
    })
    void Promise.all([faded, preloadPhoto(getDishPhoto(dishId), PHOTO_SIZES)]).then(() =>
      commit({ mode: 'swap', stopChanged, fromHeight: bodyRef.current?.offsetHeight }),
    )
  }, [dishId, stopId])

  // Animate the committed change (before paint, so new nodes never flash).
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root || view.rev === 0) return
    const reduce = prefersReducedMotion()
    const q = gsap.utils.selector(root)
    const reveal = q('[data-reveal]')
    const stopParts = q('[data-stop]')
    inTl.current?.kill()
    outTween.current?.kill()

    if (view.mode === 'none' || reduce) {
      gsap.set([...reveal, ...stopParts], { autoAlpha: 1, y: 0 })
      gsap.set(q('[data-photo-media]'), { scale: 1 })
      if (bodyRef.current) gsap.set(bodyRef.current, { clearProps: 'height' })
      if (view.mode === 'enter') {
        rootTween.current?.kill()
        rootTween.current = gsap.fromTo(root, { autoAlpha: 0, x: 0 }, { autoAlpha: 1, duration: 0.25, ease: 'none' })
      }
      return
    }

    const tl = gsap.timeline({ defaults: { ease: EASE.reveal } })
    if (view.mode === 'enter') {
      rootTween.current?.kill()
      tl.fromTo(root, { autoAlpha: 0, x: -20 }, { autoAlpha: 1, x: 0, duration: 0.7, ease: 'power2.out' }, 0)
        .fromTo(stopParts, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.6 }, 0.1)
        .fromTo(reveal, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.06 }, 0.18)
        .fromTo(q('[data-photo-media]'), { scale: 1.08 }, { scale: 1, duration: 1.4, ease: 'power2.out' }, 0.15)
    } else {
      const body = bodyRef.current
      if (body && view.fromHeight !== undefined) {
        const to = body.offsetHeight
        if (Math.abs(to - view.fromHeight) > 1)
          tl.fromTo(
            body,
            { height: view.fromHeight },
            { height: to, duration: 0.45, ease: 'power2.inOut', clearProps: 'height' },
            0,
          )
      }
      if (view.stopChanged) tl.fromTo(stopParts, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.5 }, 0.05)
      tl.fromTo(reveal, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.05 }, 0.1).fromTo(
        q('[data-photo-media]'),
        { scale: 1.06 },
        { scale: 1, duration: 1.2, ease: 'power2.out' },
        0.1,
      )
    }
    inTl.current = tl
  }, [view])

  const shown = view.shown
  const live = dishId ? liveText(dishId, stopId, t) : ''

  return (
    <>
      <aside
        ref={rootRef}
        aria-labelledby={shown ? titleId : undefined}
        inert={!dishId}
        data-dish-panel={shown?.dishId}
        className={cn(
          'pointer-events-auto relative isolate flex max-h-[calc(100svh-7rem)] w-[min(400px,32vw)] flex-col overflow-hidden',
          'rounded-2xl border border-gold-pale/15 bg-ink/70 text-steam backdrop-blur-xl backdrop-saturate-150',
          'shadow-[0_30px_70px_-30px_rgb(0_0_0/0.65),inset_0_1px_0_rgb(255_253_248/0.04)]',
          className,
        )}
      >
        {/* Gold hairline catching the light along the top edge. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-8 top-0 h-px bg-linear-to-r from-transparent via-gold/55 to-transparent"
        />
        {shown ? <PanelContent shown={shown} titleId={titleId} bodyRef={bodyRef} ui={ui} isThai={isThai} t={t} /> : null}
      </aside>
      <p aria-live="polite" aria-atomic="true" className="sr-only">
        {live}
      </p>
    </>
  )
}

type T = ReturnType<typeof useTranslation<['dishes', 'map']>>['t']
type DishKey = 'pho-ha-noi'

function dishText(t: T, id: DishId) {
  const key = id as DishKey
  return {
    name: t(`dishes:${key}.name`),
    place: t(`dishes:${key}.place`),
    /** The client's one-line subtitle; only some dishes have one. */
    tagline: t(`dishes:${key}.tagline`, { defaultValue: '' }),
    summary: t(`dishes:${key}.summary`),
    photoAlt: t(`dishes:${key}.photoAlt`),
  }
}

function liveText(dishId: DishId, stopId: string | null, t: T): string {
  const s = resolveStop(stopId, dishId)
  const name = dishText(t, dishId).name
  return s ? `${pad2(s.index + 1)} · ${s.stop.name}: ${name}` : name
}

interface PanelContentProps {
  shown: Shown
  titleId: string
  bodyRef: React.RefObject<HTMLDivElement | null>
  ui: (typeof UI)[keyof typeof UI]
  isThai: boolean
  t: T
}

function PanelContent({ shown, titleId, bodyRef, ui, isThai, t }: PanelContentProps) {
  const { dishId } = shown
  const s = resolveStop(shown.stopId, dishId)
  const number = pad2((s?.index ?? 0) + 1)
  const stopDishes = s?.stop.dishIds ?? [dishId]
  const multi = stopDishes.length > 1
  const current = stopDishes.indexOf(dishId)
  const { name, place, tagline, summary, photoAlt } = dishText(t, dishId)
  const parent = LINEAGE[dishId]
  const photo = getDishPhoto(dishId)
  const heritage = getDish(dishId)?.heritage === 'national-ich'

  return (
    <>
      <header data-stop className="shrink-0 px-6 pt-5">
        <p className="flex items-center gap-2.5 font-caps text-[0.6875rem] leading-[1.6] font-medium tracking-[0.26em] uppercase">
          <span className="text-gold tabular-nums">{number}</span>
          <span aria-hidden className="text-gold/45">
            ·
          </span>
          <span lang="vi" className="text-steam">
            {s?.stop.name}
          </span>
          <span aria-hidden className="h-px min-w-4 flex-1 bg-linear-to-r from-gold-pale/30 to-transparent" />
          {multi ? (
            <span className="tracking-[0.14em] text-teal-wash/60 tabular-nums">
              <span className="text-gold-pale">{pad2(current + 1)}</span> / {pad2(stopDishes.length)}
            </span>
          ) : null}
        </p>

        {multi ? (
          <ol
            aria-label={ui.dishesHere}
            className="mt-3.5 grid gap-2"
            style={{ gridTemplateColumns: `repeat(${stopDishes.length}, minmax(0, 1fr))` }}
          >
            {stopDishes.map((id, i) => {
              const isCurrent = i === current
              return (
                <li key={id} aria-current={isCurrent ? 'step' : undefined} className="min-w-0">
                  <span
                    aria-hidden
                    className={cn(
                      'block h-0.5 rounded-full transition-colors duration-500',
                      isCurrent ? 'bg-gold' : i < current ? 'bg-gold-pale/35' : 'bg-steam/12',
                    )}
                  />
                  <span
                    lang="vi"
                    className={cn(
                      'mt-1.5 block truncate text-[0.6875rem] leading-[1.5] font-medium transition-colors duration-500',
                      isCurrent ? 'text-steam' : 'text-teal-wash/45',
                    )}
                  >
                    {SHORT_NAME[id] ?? dishText(t, id).name}
                  </span>
                </li>
              )
            })}
          </ol>
        ) : null}
      </header>

      <div ref={bodyRef} className="min-h-0 overflow-hidden">
        <div className="px-6 pt-4 pb-6">
          <figure
            data-reveal
            className="relative aspect-[3/2] max-h-[30svh] w-full overflow-hidden rounded-xl bg-teal-night"
          >
            {photo ? (
              <img
                data-photo-media
                src={photo.src}
                srcSet={photo.srcSet}
                sizes={PHOTO_SIZES}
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
            )}
            {/* Hairline + a soft lower shade so the photo sits in the dark card rather than on it. */}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-xl shadow-[inset_0_0_0_1px_rgb(241_230_192/0.12),inset_0_-40px_40px_-30px_rgb(11_53_64/0.45)]"
            />
          </figure>

          {parent ? (
            <p data-reveal className="mt-4 flex items-center gap-1.5 text-xs leading-[1.5] text-gold-pale/75">
              <CornerDownRight aria-hidden className="size-3.5 shrink-0 text-gold/80" strokeWidth={1.5} />
              <span>
                {ui.bornFrom}{' '}
                <span lang="vi" className="font-semibold text-gold-pale">
                  {dishText(t, parent).name}
                </span>
              </span>
            </p>
          ) : null}

          <h2
            id={titleId}
            data-reveal
            lang="vi"
            className={cn(
              'font-display text-[clamp(1.625rem,2.25vw,2.25rem)] leading-[1.12] font-bold text-balance text-steam',
              parent ? 'mt-1.5' : 'mt-5',
            )}
          >
            {name}
          </h2>

          {tagline ? (
            <p
              data-reveal
              className={cn(
                'text-gold',
                isThai
                  ? 'mt-1 font-script text-base leading-[1.6] font-medium'
                  : 'mt-0.5 font-script text-[clamp(1.5rem,1.9vw,1.875rem)] leading-[1.25]',
              )}
            >
              {tagline}
            </p>
          ) : null}

          <p data-reveal className="mt-2.5 flex gap-1.5 text-[0.8125rem] leading-[1.5] text-teal-wash/80">
            <MapPin aria-hidden className="mt-[0.2em] size-[1.1em] shrink-0 text-gold/80" strokeWidth={1.75} />
            <span>
              <LangRuns text={place} />
            </span>
          </p>

          <p
            data-reveal
            className="mt-4 border-t border-gold-pale/12 pt-4 text-[0.9375rem] leading-[1.65] text-pretty text-steam/85"
          >
            <LangRuns text={summary} />
          </p>

          {heritage ? (
            <p data-reveal className="mt-3.5 flex gap-2 text-[0.6875rem] leading-[1.5] text-gold-pale/70">
              <Landmark aria-hidden className="mt-[0.1em] size-[1.15em] shrink-0 text-gold/80" strokeWidth={1.5} />
              <span>{t('map:heritage.nationalIch')}</span>
            </p>
          ) : null}
        </div>
      </div>
    </>
  )
}

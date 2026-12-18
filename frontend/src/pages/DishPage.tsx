import { ArrowLeft, ArrowRight, BookOpen, CornerDownRight, ImageIcon, Landmark, MapPin, Play, X } from 'lucide-react'
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Link, type Location, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'

import { type DishId, getDish } from '@/content/dishes'
import { type DishMedia, type DishMediaSlot, getDishMedia } from '@/content/dishMedia'
import { getDishPhoto } from '@/content/dishPhotos'
import { BunnyBackgroundVideo } from '@/components/media/BunnyBackgroundVideo'
import { LangRuns } from '@/features/journey/panels/LangRuns'
import { TERRAIN_BEATS, TERRAIN_PALETTE, TERRAIN_STOPS } from '@/features/terrain/contract'
import { LINEAGE } from '@/features/terrain/hud/dish/labels'
import { EASE, gsap } from '@/lib/gsap'
import { prefersReducedMotion } from '@/lib/motion'
import { setPageCovered } from '@/lib/pageCover'
import { setSmoothScrollHeld } from '@/lib/scroll'
import { cn } from '@/lib/utils'

/*
 * Dish detail, `/:lang/dish/:id` (architecture §4.1).
 *
 * Opened from the journey (the dish panel's link carries `state.backgroundLocation`), it is a full-screen page laid
 * over the home page, which stays mounted underneath: closing it (back button, Esc, the browser's Back) returns to
 * the exact place in the journey with no reload of the 3D map. While open, the home page is inert, its smooth
 * scroll is held and the terrain stops drawing (lib/pageCover). Opened from a shared link or a reload, the same
 * content renders as an ordinary page under the site header.
 *
 * Content: the dish's photo, stop and bowl number, name, tagline, place, heritage note, lineage, the story, the
 * other dishes of its stop, and the previous / next bowl of the tour. Text comes from the `dishes` namespace.
 */

/** Dishes of the tour, in journey order: the pages that exist, and the prev / next order. */
const TOUR: readonly DishId[] = TERRAIN_BEATS.map((b) => b.dishId)

export interface DishLinkState {
  /** The page under the overlay (set by links opened from the journey). */
  backgroundLocation?: Location
}

type T = ReturnType<typeof useTranslation<['dishes', 'map']>>['t']
type DishKey = 'pho-ha-noi'

function dishText(t: T, id: DishId) {
  const key = id as DishKey
  return {
    name: t(`dishes:${key}.name`),
    place: t(`dishes:${key}.place`),
    /** A note from the book (history, sources); only some dishes have one. */
    note: t(`dishes:${key}.note`, { defaultValue: '' }),
    tagline: t(`dishes:${key}.tagline`, { defaultValue: '' }),
    story: t(`dishes:${key}.story`),
    summary: t(`dishes:${key}.summary`),
    photoAlt: t(`dishes:${key}.photoAlt`),
  }
}

const stopOf = (id: DishId) => TERRAIN_STOPS.find((s) => s.dishIds.includes(id)) ?? null

export default function DishPage({ overlay = false }: { overlay?: boolean }) {
  const { lang = 'en', id = '' } = useParams()
  const location = useLocation()
  const background = (location.state as DishLinkState | null)?.backgroundLocation
  if (!(TOUR as readonly string[]).includes(id)) return <Navigate to={`/${lang}`} replace />
  const dishId = id as DishId

  if (overlay && background) return <DishOverlay id={dishId} lang={lang} background={background} />

  return (
    <main
      id="main"
      tabIndex={-1}
      data-header-theme="stage"
      className="min-h-svh text-steam outline-none"
      style={{ backgroundColor: TERRAIN_PALETTE.bgOuter, backgroundImage: STAGE }}
    >
      <Suspense fallback={<div className="min-h-svh" />}>
        <DishBody id={dishId} lang={lang} back={{ kind: 'link', to: `/${lang}` }} />
      </Suspense>
    </main>
  )
}

const STAGE = `radial-gradient(ellipse 90% 70% at 30% 20%, ${TERRAIN_PALETTE.bgInner}, ${TERRAIN_PALETTE.bgOuter} 75%)`

function DishOverlay({ id, lang, background }: { id: DishId; lang: string; background: Location }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const rootRef = useRef<HTMLDivElement>(null)
  const closing = useRef(false)

  const close = useCallback(() => {
    if (closing.current) return
    closing.current = true
    // Back in history when we came from the journey; after a reload there is nothing behind us: go to it.
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    const leave = () => {
      if (idx > 0) navigate(-1)
      else navigate(background, { replace: true })
    }
    const el = rootRef.current
    if (!el || prefersReducedMotion()) {
      leave()
      return
    }
    gsap.to(el, { autoAlpha: 0, y: 12, duration: 0.3, ease: 'power1.in', onComplete: leave })
  }, [navigate, background])

  // Cover the home page: inert, scroll held, terrain paused; focus moves in and comes back on close.
  useLayoutEffect(() => {
    const root = document.getElementById('root')
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    root?.setAttribute('inert', '')
    setSmoothScrollHeld(true)
    setPageCovered(true)
    rootRef.current?.focus({ preventScroll: true })
    return () => {
      root?.removeAttribute('inert')
      setSmoothScrollHeld(false)
      setPageCovered(false)
      before?.focus({ preventScroll: true })
    }
  }, [])

  // Enter: the sheet fades in, rising a little.
  useLayoutEffect(() => {
    const el = rootRef.current
    if (!el) return
    const tween = prefersReducedMotion()
      ? gsap.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2 })
      : gsap.fromTo(el, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power2.out' })
    return () => {
      tween.kill()
    }
  }, [])

  // Another dish (prev / next): start at the top.
  useEffect(() => {
    rootRef.current?.scrollTo({ top: 0 })
  }, [id])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  return createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={t('dish.dialogLabel')}
      tabIndex={-1}
      // Lenis is held; this scrolls natively (data-lenis-prevent), and never chains into the page under it.
      data-lenis-prevent
      className="invisible fixed inset-0 z-[calc(var(--z-header)+5)] overflow-y-auto overscroll-contain text-steam outline-none"
      style={{ backgroundColor: TERRAIN_PALETTE.bgOuter, backgroundImage: STAGE }}
    >
      <button
        type="button"
        onClick={close}
        aria-label={t('dish.close')}
        className="fixed top-[calc(1rem+env(safe-area-inset-top))] right-4 z-10 grid size-11 place-items-center rounded-full border border-gold-pale/25 bg-ink/80 text-steam transition-colors hover:border-gold-pale/60 hover:text-gold-pale focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold md:top-7 md:right-8"
      >
        <X aria-hidden className="size-5" strokeWidth={1.5} />
      </button>
      <Suspense fallback={<div className="min-h-svh" />}>
        <DishBody id={id} lang={lang} back={{ kind: 'close', onClose: close }} background={background} />
      </Suspense>
    </div>,
    document.body,
  )
}

type Back = { kind: 'close'; onClose: () => void } | { kind: 'link'; to: string }

interface DishBodyProps {
  id: DishId
  lang: string
  back: Back
  /** Overlay only: kept on every in-page link, so Back still returns to the journey. */
  background?: Location
}

function DishBody({ id, lang, back, background }: DishBodyProps) {
  const { t, i18n } = useTranslation(['dishes', 'map'])
  const { t: tUi } = useTranslation()
  const isThai = (i18n.resolvedLanguage ?? i18n.language ?? '').startsWith('th')
  const rootRef = useRef<HTMLDivElement>(null)

  const text = dishText(t, id)
  const photo = getDishPhoto(id)
  const stop = stopOf(id)
  const n = TOUR.indexOf(id)
  const prev = n > 0 ? TOUR[n - 1] : null
  const next = n < TOUR.length - 1 ? TOUR[n + 1] : null
  const parent = LINEAGE[id]
  const heritage = getDish(id)?.heritage === 'national-ich'
  const siblings = (stop?.dishIds ?? []).filter((d) => d !== id)

  /** In the overlay, dish-to-dish links replace the entry (Back still closes) and keep the page underneath. */
  const linkProps = (to: DishId) => ({
    to: `/${lang}/dish/${to}`,
    ...(background ? { replace: true, state: { backgroundLocation: background } satisfies DishLinkState } : {}),
  })

  // Content rises in on open and on every dish change; the photo settles from a slight zoom.
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root || prefersReducedMotion()) return
    const q = gsap.utils.selector(root)
    const tl = gsap.timeline({ defaults: { ease: EASE.reveal } })
    tl.fromTo(q('[data-rise]'), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.06 }, 0.1)
    tl.fromTo(q('[data-photo]'), { scale: 1.06 }, { scale: 1, duration: 1.4, ease: 'power2.out' }, 0)
    return () => {
      tl.kill()
    }
  }, [id])

  const backLabel = tUi('dish.back')
  const backClass =
    'inline-flex items-center gap-2 rounded-full py-2 pr-3 text-sm text-steam/80 transition-colors hover:text-gold-pale focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold'

  return (
    <div
      ref={rootRef}
      className="mx-auto w-full max-w-[76rem] px-5 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(4rem+env(safe-area-inset-bottom))] md:px-10 md:pt-8 md:pb-24"
    >
      <div className={cn('flex min-h-11 items-center', back.kind === 'link' && 'pt-16 md:pt-20')}>
        {back.kind === 'close' ? (
          <button type="button" onClick={back.onClose} className={backClass}>
            <ArrowLeft aria-hidden className="size-4" strokeWidth={1.5} />
            {backLabel}
          </button>
        ) : (
          <Link to={back.to} className={backClass}>
            <ArrowLeft aria-hidden className="size-4" strokeWidth={1.5} />
            {backLabel}
          </Link>
        )}
      </div>

      <article className="mt-6 grid gap-8 md:mt-10 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:items-start md:gap-14 lg:gap-20">
        <figure className="relative aspect-[4/3] overflow-hidden rounded-[1.25rem] bg-teal-night md:sticky md:top-8 md:rounded-[1.75rem]">
          {photo ? (
            <img
              data-photo
              src={photo.src}
              srcSet={photo.srcSet}
              sizes="(max-width: 767px) 100vw, 640px"
              width={photo.width}
              height={photo.height}
              alt={text.photoAlt}
              decoding="async"
              className="size-full object-cover"
            />
          ) : null}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_40px_6px_rgb(11_53_64/0.4)]"
          />
        </figure>

        <div className="min-w-0">
          <p
            data-rise
            className="flex flex-wrap items-center gap-x-3 gap-y-1 font-caps text-[0.6875rem] font-medium tracking-[0.3em] text-gold-pale/80 uppercase [:root:lang(th)_&]:tracking-normal [:root:lang(th)_&]:normal-case"
          >
            {stop ? <span lang="vi">{stop.name}</span> : null}
            {stop ? <span aria-hidden className="h-px w-6 bg-gold-pale/40" /> : null}
            <span>{tUi('dish.bowl', { n: n + 1, total: TOUR.length })}</span>
          </p>

          <h1
            data-rise
            lang="vi"
            className="mt-4 font-display text-[clamp(2.25rem,5vw,3.75rem)] leading-[1.05] font-semibold text-balance text-steam"
          >
            {text.name}
          </h1>

          {text.tagline ? (
            <p
              data-rise
              className={cn(
                'text-gold',
                isThai
                  ? 'mt-2 text-lg leading-[1.6] font-medium'
                  : 'mt-1 font-script text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.2]',
              )}
            >
              {text.tagline}
            </p>
          ) : null}

          <ul data-rise className="mt-6 space-y-2 text-sm leading-[1.5] text-teal-wash/85">
            <li className="flex gap-2">
              <MapPin aria-hidden className="mt-[0.15em] size-4 shrink-0 text-gold/80" strokeWidth={1.5} />
              <span>
                <LangRuns text={text.place} />
              </span>
            </li>
            {text.note ? (
              <li className="flex gap-2 text-gold-pale/80">
                <BookOpen aria-hidden className="mt-[0.15em] size-4 shrink-0 text-gold/80" strokeWidth={1.5} />
                <span>
                  <LangRuns text={text.note} />
                </span>
              </li>
            ) : null}
            {heritage ? (
              <li className="flex gap-2 text-gold-pale/80">
                <Landmark aria-hidden className="mt-[0.15em] size-4 shrink-0 text-gold/80" strokeWidth={1.5} />
                <span>{t('map:heritage.nationalIch')}</span>
              </li>
            ) : null}
            {parent ? (
              <li className="flex gap-2">
                <CornerDownRight aria-hidden className="mt-[0.15em] size-4 shrink-0 text-gold/80" strokeWidth={1.5} />
                <span>
                  {tUi('terrain.panel.bornFrom')}{' '}
                  <Link
                    {...linkProps(parent)}
                    lang="vi"
                    className="font-semibold text-gold-pale underline decoration-gold-pale/30 underline-offset-4 hover:decoration-gold-pale"
                  >
                    {dishText(t, parent).name}
                  </Link>
                </span>
              </li>
            ) : null}
          </ul>

          <div data-rise aria-hidden className="mt-8 h-px w-16 bg-gold-pale/35" />

          {/* Lead: the short summary; the full story runs below, between the photos and films. */}
          <p data-rise className="mt-8 text-lg leading-[1.75] font-light text-pretty text-steam/90 md:text-xl md:leading-[1.7]">
            <LangRuns text={text.summary} />
          </p>

          {siblings.length ? (
            <section data-rise aria-labelledby="dish-siblings" className="mt-10">
              <h2
                id="dish-siblings"
                className="font-caps text-[0.6875rem] font-medium tracking-[0.3em] text-gold-pale/70 uppercase [:root:lang(th)_&]:tracking-normal [:root:lang(th)_&]:normal-case"
              >
                {tUi('dish.atThisStop')}
              </h2>
              <ul className="mt-4 flex flex-wrap gap-2">
                {siblings.map((d) => (
                  <li key={d}>
                    <Link
                      {...linkProps(d)}
                      lang="vi"
                      className="inline-flex rounded-full border border-gold-pale/25 px-4 py-2 text-sm text-steam/90 transition-colors hover:border-gold-pale/60 hover:text-gold-pale focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
                    >
                      {dishText(t, d).name}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </article>

      <DishStory
        key={id}
        title={tUi('dish.story')}
        story={text.story}
        media={getDishMedia(id)}
        photoAlt={text.photoAlt}
        soon={{ photo: tUi('dish.photoSoon'), video: tUi('dish.videoSoon') }}
      />

      <nav
        aria-label={`${tUi('dish.prev')} / ${tUi('dish.next')}`}
        className="mt-14 grid gap-3 border-t border-gold-pale/15 pt-8 sm:grid-cols-2 md:mt-20"
      >
        {prev ? <BowlLink dir="prev" id={prev} label={tUi('dish.prev')} t={t} link={linkProps(prev)} /> : <span />}
        {next ? <BowlLink dir="next" id={next} label={tUi('dish.next')} t={t} link={linkProps(next)} /> : null}
      </nav>
    </div>
  )
}

interface BowlLinkProps {
  dir: 'prev' | 'next'
  id: DishId
  label: string
  t: T
  link: { to: string; replace?: boolean; state?: DishLinkState }
}

function BowlLink({ dir, id, label, t, link }: BowlLinkProps) {
  const photo = getDishPhoto(id)
  const next = dir === 'next'
  return (
    <Link
      {...link}
      className={cn(
        'group flex items-center gap-4 rounded-[1.25rem] border border-gold-pale/15 p-3 transition-colors hover:border-gold-pale/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold',
        next && 'sm:col-start-2 sm:flex-row-reverse sm:text-right',
      )}
    >
      <span className="block size-16 shrink-0 overflow-hidden rounded-xl bg-teal-night">
        {photo ? (
          <img
            src={photo.src}
            srcSet={photo.srcSet}
            sizes="64px"
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
        ) : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('flex items-center gap-1.5 text-xs text-teal-wash/75', next && 'sm:justify-end')}>
          {next ? null : <ArrowLeft aria-hidden className="size-3.5" strokeWidth={1.5} />}
          {label}
          {next ? <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.5} /> : null}
        </span>
        <span lang="vi" className="mt-1 block truncate font-display text-lg font-semibold text-steam group-hover:text-gold-pale">
          {dishText(t, id).name}
        </span>
      </span>
    </Link>
  )
}

/** Split the story into up to three runs of whole sentences (Thai has no full stops: it stays one run). */
function storyParts(story: string): string[] {
  const sentences = story.split(/(?<=[.!?])\s+/).filter(Boolean)
  if (sentences.length < 3) return [story]
  const size = Math.ceil(sentences.length / 3)
  return [0, 1, 2].map((i) => sentences.slice(i * size, (i + 1) * size).join(' ')).filter(Boolean)
}

interface DishStoryProps {
  title: string
  story: string
  media: DishMedia
  photoAlt: string
  soon: { photo: string; video: string }
}

/*
 * The story, interleaved with photos and films (content/dishMedia.ts), in an editorial rhythm:
 *   paragraph | portrait  →  full-width film  →  portrait | paragraph  →  photo pair  →  closing paragraph.
 * Phones: one column, media between the paragraphs.
 */
function DishStory({ title, story, media, photoAlt, soon }: DishStoryProps) {
  const [p1, p2, p3] = storyParts(story)
  const prose = 'text-[1.0625rem] leading-[1.85] font-light text-pretty text-steam/90 md:text-lg md:leading-[1.9]'
  const frame = (slot: DishMediaSlot, aspect: string, sizes: string) => (
    <MediaFrame slot={slot} aspect={aspect} sizes={sizes} alt={photoAlt} soon={soon} />
  )
  return (
    <section aria-labelledby="dish-story" className="mt-16 space-y-10 md:mt-24 md:space-y-20">
      <div className="grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] md:gap-16">
        <div>
          <h2
            id="dish-story"
            className="font-caps text-[0.6875rem] font-medium tracking-[0.3em] text-gold-pale/70 uppercase [:root:lang(th)_&]:tracking-normal [:root:lang(th)_&]:normal-case"
          >
            {title}
          </h2>
          <p className={cn('mt-4', prose)}>
            <LangRuns text={p1} />
          </p>
        </div>
        {frame(media.aside, 'aspect-[4/5]', '(max-width: 767px) 100vw, 480px')}
      </div>

      {frame(media.wide, 'aspect-video', '100vw')}

      {p2 ? (
        <div className="grid items-center gap-8 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] md:gap-16">
          <div className="max-md:order-2">{frame(media.aside2, 'aspect-[4/5]', '(max-width: 767px) 100vw, 480px')}</div>
          <p className={prose}>
            <LangRuns text={p2} />
          </p>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 md:gap-6">
        {frame(media.pair[0], 'aspect-[3/2]', '(max-width: 639px) 100vw, 600px')}
        {frame(media.pair[1], 'aspect-[3/2]', '(max-width: 639px) 100vw, 600px')}
      </div>

      {p3 ? (
        <p className={cn('mx-auto max-w-[42rem]', prose)}>
          <LangRuns text={p3} />
        </p>
      ) : null}
    </section>
  )
}

/** One photo or film; a calm "coming soon" frame while the slot has no file. Films play muted, looping. */
function MediaFrame({
  slot,
  aspect,
  sizes,
  alt,
  soon,
}: {
  slot: DishMediaSlot
  aspect: string
  sizes: string
  alt: string
  soon: { photo: string; video: string }
}) {
  const box = cn('relative overflow-hidden rounded-[1.25rem] bg-teal-night md:rounded-[1.75rem]', aspect)
  if (slot.kind === 'video' && slot.videoId) {
    return (
      <figure className={box}>
        <BunnyBackgroundVideo videoId={slot.videoId} className="absolute inset-0 size-full object-cover" />
      </figure>
    )
  }
  // A photo; in a video slot it stands in until the clip exists.
  if (slot.photo) {
    const p = slot.photo
    return (
      <figure className={box}>
        <img
          src={p.src}
          srcSet={p.srcSet}
          sizes={sizes}
          width={p.width}
          height={p.height}
          alt={slot.alt ?? alt}
          loading="lazy"
          decoding="async"
          className={cn('size-full', slot.contain ? 'object-contain p-[6%]' : 'object-cover')}
          style={slot.focus ? { objectPosition: slot.focus } : undefined}
        />
      </figure>
    )
  }
  const Icon = slot.kind === 'video' ? Play : ImageIcon
  return (
    <figure className={cn(box, 'grid place-items-center border border-gold-pale/12')}>
      <figcaption className="flex flex-col items-center gap-3 text-xs text-teal-wash/55">
        <span className="grid size-12 place-items-center rounded-full border border-gold-pale/20">
          <Icon aria-hidden className="size-5 text-gold-pale/50" strokeWidth={1.25} />
        </span>
        {slot.kind === 'video' ? soon.video : soon.photo}
      </figcaption>
    </figure>
  )
}

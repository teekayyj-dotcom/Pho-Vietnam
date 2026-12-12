import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import { dishes, dishesByProvince, DISH_PROVINCE_CODES, dishNumber, getDish } from '@/content'
import {
  type FocusInsets,
  type MapCamera,
  type MapPin,
  useMapCamera,
  useNearViewport,
  VietnamMap,
} from '@/features/map'
import { BOOK_EXIT_SVH } from '@/features/book'
import { gsap, useGSAP } from '@/lib/gsap'
import { MOTION_QUERIES, prefersReducedMotion } from '@/lib/motion'
import { parseLangRuns } from '@/lib/text'
import { cn } from '@/lib/utils'

/*
 * The map section (content-flow §5, first cut): the live map of Vietnam right after the book, whose last
 * frame is the book's map page filling the viewport. Same cream ground, so the printed map hands over to
 * the live one. Explore mode: dish provinces washed, dish pins, any province selectable; a side panel
 * (below the map on narrow screens) lists the 9 dishes north → south and details the selected province.
 * The scroll-driven 9-chapter journey comes later. Target of the book's "Skip to the map" (tabIndex -1).
 *
 * Handoff from the book (motion only): the section is pulled up under the book's sticky stage by
 * BOOK_EXIT_SVH + 100svh and holds its first frame (sticky) over that span, while the book zooms through its
 * map page and dissolves. Scrubbed on the same span: the live map rises out of the cream, then the panel
 * slides in. Reduced motion: no overlap, the book ends with its static panels and this section follows.
 */
const HOLD = `${BOOK_EXIT_SVH + 100}svh`

const WIDE_QUERY = '(min-width: 1024px)'
/** Stable objects (a new one rebuilds the camera). Top: the fixed header; right: the side panel. */
const WIDE_INSETS: FocusInsets = { top: 80, right: 416 }
const NARROW_INSETS: FocusInsets = { top: 72 }

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(query)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

/** Renders `<vi>…</vi>` runs of a locale string with lang="vi". */
function LangRuns({ text }: { text: string }) {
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

/**
 * Inside <VietnamMap>: frames `code` (a dish picked from the list), or the whole country when it clears.
 * After a camera rebuild (resize, insets) it snaps instead of flying; the map has already reset to home.
 */
function CameraFollow({ code }: { code: string | null }) {
  const cam = useMapCamera()
  const lastCamera = useRef<MapCamera | null>(null)

  useEffect(() => {
    const rebuilt = lastCamera.current !== cam.camera
    lastCamera.current = cam.camera
    if (!code && rebuilt) return
    const target = code ? cam.frameProvinces([code]) : cam.home()
    if (rebuilt || prefersReducedMotion()) cam.jumpTo(target)
    else cam.flyTo(target)
  }, [cam, code])

  return null
}

const chip =
  'rounded-full border border-ink/15 bg-steam/90 px-3 py-1 text-xs font-medium text-ink transition-colors hover:bg-sand-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-deep'

function ProvinceDetail({ code, onClear }: { code: string; onClear: () => void }) {
  const { t } = useTranslation(['map', 'dishes'])
  const here = dishesByProvince.get(code) ?? []
  return (
    <div className="border-t border-ink/10 pt-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-display text-2xl leading-[1.15] font-bold text-teal-deep" lang="vi">
          {t(`map:provinces.${code}` as 'map:provinces.01')}
        </h3>
        <button type="button" className={chip} onClick={onClear}>
          {t('map:explore.clear')}
        </button>
      </div>
      {here.length ? (
        <ul className="mt-3 flex flex-col gap-3">
          {here.map((d) => (
            <li key={d.id}>
              <p className="text-base font-bold" lang="vi">
                {t(`dishes:${d.id}.name` as 'dishes:pho-ha-noi.name')}
              </p>
              <p className="mt-1 text-sm leading-[1.65]">
                <LangRuns text={t(`dishes:${d.id}.summary` as 'dishes:pho-ha-noi.summary')} />
              </p>
              {d.heritage === 'national-ich' ? (
                <p className="mt-1 text-xs font-medium text-teal-deep">{t('map:heritage.nationalIch')}</p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-ink-soft">{t('map:explore.noDish')}</p>
      )}
    </div>
  )
}

export function JourneySection() {
  const { t } = useTranslation(['translation', 'map', 'dishes'])
  const rootRef = useRef<HTMLElement>(null)
  const holdRef = useRef<HTMLDivElement>(null)
  const mapLayerRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const near = useNearViewport(rootRef)
  const wide = useMediaQuery(WIDE_QUERY)
  const motion = useMediaQuery(MOTION_QUERIES.motion)

  useGSAP(
    () => {
      if (!motion) return
      const tl = gsap.timeline({
        scrollTrigger: { id: 'journey-handoff', trigger: holdRef.current, start: 'top top', end: 'bottom bottom', scrub: 0.6 },
      })
      tl.fromTo(mapLayerRef.current, { opacity: 0, scale: 1.05 }, { opacity: 1, scale: 1, ease: 'power1.out', duration: 0.6 }, 0.25)
      if (wide) tl.fromTo(panelRef.current, { opacity: 0, x: 40 }, { opacity: 1, x: 0, ease: 'power2.out', duration: 0.45 }, 0.55)
      tl.set({}, {}, 1)
    },
    { scope: rootRef, dependencies: [motion, wide] },
  )

  const [selected, setSelected] = useState<string | null>(null)
  const [activeDishId, setActiveDishId] = useState<string | null>(null)
  /** What the camera frames: set from the dish list only (a click on the map selects without moving). */
  const [cameraCode, setCameraCode] = useState<string | null>(null)

  const activeDish = activeDishId ? getDish(activeDishId) : undefined
  const pins: MapPin[] = dishes.map((d) => ({
    id: d.id,
    anchor: d.anchor,
    active: d.id === activeDishId,
    label: d.id === activeDishId ? t(`dishes:${d.id}.name` as 'dishes:pho-ha-noi.name') : undefined,
  }))

  const clear = () => {
    setSelected(null)
    setActiveDishId(null)
    setCameraCode(null)
  }

  const panel = (
    <div
      ref={panelRef}
      data-lenis-prevent={wide || undefined}
      className={cn(
        'relative z-(--z-panel) flex flex-col gap-5 px-5 pt-6 pb-20',
        'lg:absolute lg:top-24 lg:right-6 lg:max-h-[calc(100%-7.5rem)] lg:w-[24rem] lg:overflow-auto lg:rounded-lg lg:border lg:border-ink/10 lg:bg-sand-light/95 lg:p-6 lg:shadow-[0_8px_24px_rgb(11_53_64/0.06)]',
      )}
    >
      <header>
        <h2
          id="journey-title"
          className="font-display text-[clamp(2rem,3.2vw,2.75rem)] leading-[1.15] font-bold text-teal-deep"
        >
          {t('sections.journey')}
        </h2>
        <p className="mt-2 text-sm text-ink-soft">{t('map:explore.prompt')}</p>
      </header>

      <div aria-live="polite">{selected ? <ProvinceDetail code={selected} onClear={clear} /> : null}</div>

      <ol className="flex flex-col gap-1 border-t border-ink/10 pt-3">
        {dishes.map((d) => (
          <li key={d.id}>
            <button
              type="button"
              aria-pressed={d.id === activeDishId}
              onClick={() => {
                setActiveDishId(d.id)
                setSelected(d.provinceCode)
                setCameraCode(d.provinceCode)
              }}
              className="group flex w-full items-baseline gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-cream/80 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-deep aria-pressed:bg-teal-deep aria-pressed:text-steam"
            >
              <span className="w-6 shrink-0 text-xs text-gold-deep tabular-nums group-aria-pressed:text-gold-pale">
                {dishNumber(d)}
              </span>
              <span className="flex flex-col">
                <span className="font-semibold" lang="vi">
                  {t(`dishes:${d.id}.name` as 'dishes:pho-ha-noi.name')}
                </span>
                <span className="text-xs text-ink-soft group-aria-pressed:text-steam/80">
                  <LangRuns text={t(`dishes:${d.id}.place` as 'dishes:pho-ha-noi.place')} />
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )

  return (
    <section
      ref={rootRef}
      id="journey"
      data-header-theme="light"
      aria-labelledby="journey-title"
      tabIndex={-1}
      className="relative z-[1] bg-cream text-ink outline-none"
      style={motion ? { marginTop: `calc(-1 * ${HOLD})` } : undefined}
    >
      <div ref={holdRef} className="relative" style={motion ? { height: HOLD } : undefined}>
        <div className="sticky top-0 h-svh min-h-[26rem] w-full overflow-hidden lg:min-h-[36rem]">
          <div ref={mapLayerRef} className="absolute inset-0">
            {near ? (
              <VietnamMap
                mode="explore"
                highlightCodes={DISH_PROVINCE_CODES}
                activeCodes={activeDish ? [activeDish.provinceCode] : undefined}
                pins={pins}
                selectedCode={selected}
                onSelect={(code) => {
                  setSelected(code)
                  if (code !== activeDish?.provinceCode) setActiveDishId(null)
                  if (!code) setCameraCode(null)
                }}
                focusInsets={wide ? WIDE_INSETS : NARROW_INSETS}
              >
                <CameraFollow code={cameraCode} />
              </VietnamMap>
            ) : null}
          </div>
          {wide ? panel : null}
        </div>
      </div>
      {wide ? null : panel}
    </section>
  )
}

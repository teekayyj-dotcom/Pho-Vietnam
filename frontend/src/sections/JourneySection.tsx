import { Fragment, type ReactNode, useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import { type Dish, dishes, DISH_PROVINCE_CODES, ELEMENT_TOKEN, getDish } from '@/content'
import { BOOK_EXIT_SVH } from '@/features/book'
import {
  BEATS,
  CameraFollow,
  ChapterPanel,
  CHAPTER_BEAT_INDEX,
  ExplorePanel,
  FINALE_BEAT_INDEX,
  JourneyContext,
  type JourneyContextValue,
  JourneyDriver,
  JourneyProgress,
  SteamTrail,
  useJourneyStrings,
} from '@/features/journey'
import { type FocusInsets, type MapPin, useNearViewport, VietnamMap } from '@/features/map'
import { gsap, useGSAP } from '@/lib/gsap'
import { MOTION_QUERIES } from '@/lib/motion'
import { scrollToTarget } from '@/lib/scroll'
import { cn } from '@/lib/utils'

/*
 * The map journey (content-flow §5, map-learnings §4): the live map of Vietnam right after the book, whose
 * last frame is the book's map page. One dish = one chapter, north → south; the camera flies from dish to
 * dish as the page scrolls (JourneyDriver), a steam trail links the visited stops, the Nam Định → Pleiku leg
 * pulls back to frame Hoàng Sa and Trường Sa, and the finale returns to the whole country and unlocks free
 * explore mode on the same map (clickable provinces, dish list, zoom buttons). Target of the book's
 * "Skip to the map" (tabIndex -1).
 *
 * Layout: a sticky h-svh stage (map + chapter panel + HUD) over a column of beat spacers (`[data-beat]`,
 * features/journey/beats.ts). Desktop: the panel sits on the right and the map frames to its left.
 * Mobile: the map on top, the chapter content in a bottom sheet (lower 45 %).
 *
 * Handoff from the book (motion only): the section is pulled up under the book's sticky stage by
 * BOOK_EXIT_SVH + 100svh, and its first beat (`holdRef`, the intro) holds the static whole-country home view
 * over that span while the book zooms through its map page and dissolves. Scrubbed on the same span: the live
 * map rises out of the cream, then the panel slides in. Chapter 1 starts only after the hold.
 * Reduced motion: no overlap; the journey steps beat by beat without scrub.
 */
const HOLD = `${BOOK_EXIT_SVH + 100}svh`

const WIDE_QUERY = '(min-width: 1024px)'
/** Stable objects (a new one rebuilds the camera). Top: the fixed header; right: the side panel; bottom: the sheet. */
const WIDE_INSETS: FocusInsets = { top: 80, right: 416 }
const NARROW_INSETS: FocusInsets = { top: 72, bottom: 0.45 }

const TOTAL = dishes.length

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

/** One crossfading box in the panel area; inactive boxes are inert and hidden from assistive tech. */
function PanelBox({ active, children }: { active: boolean; children: ReactNode }) {
  return (
    <div
      inert={!active}
      aria-hidden={!active || undefined}
      className={cn(
        'absolute inset-0 transition-[opacity,translate] duration-500 ease-out motion-reduce:transition-none',
        active ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0',
      )}
    >
      {children}
    </div>
  )
}

export function JourneySection() {
  const { t } = useTranslation(['translation', 'dishes'])
  const s = useJourneyStrings()
  const rootRef = useRef<HTMLElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const holdRef = useRef<HTMLDivElement>(null)
  const mapLayerRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const hudRef = useRef<HTMLDivElement>(null)
  const trailRef = useRef<SVGGElement>(null)
  const near = useNearViewport(rootRef)
  const wide = useMediaQuery(WIDE_QUERY)
  const motion = useMediaQuery(MOTION_QUERIES.motion)

  useGSAP(
    () => {
      if (!motion) return
      const tl = gsap.timeline({
        scrollTrigger: { id: 'journey-handoff', trigger: holdRef.current, start: 'top top', end: 'bottom bottom', scrub: 0.6 },
      })
      // The book's printed map already sits exactly on this map's mainland (BookSection measures it): the live
      // map fades in underneath it, in place (no scale), before the book's stage fades out (exit 0.42–0.8).
      tl.fromTo(mapLayerRef.current, { opacity: 0 }, { opacity: 1, ease: 'none', duration: 0.4 }, 0)
      if (wide) tl.fromTo(panelRef.current, { opacity: 0, x: 40 }, { opacity: 1, x: 0, ease: 'power2.out', duration: 0.45 }, 0.55)
      else tl.fromTo(panelRef.current, { opacity: 0, y: 48 }, { opacity: 1, y: 0, ease: 'power2.out', duration: 0.45 }, 0.55)
      tl.fromTo(hudRef.current, { opacity: 0 }, { opacity: 1, ease: 'none', duration: 0.3 }, 0.7)
      tl.set({}, {}, 1)
    },
    { scope: rootRef, dependencies: [motion, wide] },
  )

  /* ---------- journey state (changes per chapter, never per scroll frame) ---------- */
  const [chapter, setChapter] = useState(-1)
  const [explore, setExplore] = useState(false)
  // Explore state (finale only).
  const [selected, setSelected] = useState<string | null>(null)
  const [activeDishId, setActiveDishId] = useState<string | null>(null)
  /** What the camera frames in explore: set from the dish list only (a click on the map selects without moving). */
  const [cameraCode, setCameraCode] = useState<string | null>(null)

  const clearExplore = useCallback(() => {
    setSelected(null)
    setActiveDishId(null)
    setCameraCode(null)
  }, [])
  const onExplore = useCallback(
    (on: boolean) => {
      setExplore(on)
      if (!on) clearExplore()
    },
    [clearExplore],
  )

  const ctx = useMemo<JourneyContextValue>(() => ({ containerRef, trailRef }), [])

  /* ---------- map props ---------- */
  const pinDishId = explore ? activeDishId : (dishes[chapter]?.id ?? null)
  const pinDish = pinDishId ? getDish(pinDishId) : undefined
  const pins = useMemo<MapPin[]>(() => {
    const list = dishes.map((d) => ({
      id: d.id,
      anchor: d.anchor,
      active: d.id === pinDishId,
      label: d.id === pinDishId ? t(`dishes:${d.id}.name` as 'dishes:pho-ha-noi.name') : undefined,
    }))
    // The active pin paints last, on top of its neighbours (the Hà Nội cluster).
    return [...list.filter((p) => !p.active), ...list.filter((p) => p.active)]
  }, [pinDishId, t])
  const activeCodes = useMemo(() => (pinDish ? [pinDish.provinceCode] : undefined), [pinDish])
  const accents = useMemo(
    () => (pinDish ? { [pinDish.provinceCode]: `var(--color-${ELEMENT_TOKEN[pinDish.element]})` } : undefined),
    [pinDish],
  )

  /* ---------- navigation ---------- */
  const beatEl = (i: number) => containerRef.current?.querySelectorAll<HTMLElement>('[data-beat]')[i] ?? null
  const jumpTo = (dishIndex: number) => {
    const el = beatEl(CHAPTER_BEAT_INDEX[dishIndex] ?? -1)
    if (el) scrollToTarget(el, { offset: 1 })
  }
  const skip = () => {
    const el = beatEl(FINALE_BEAT_INDEX)
    if (el) scrollToTarget(el, { offset: 1, focus: panelRef.current })
  }
  const pickDish = (d: Dish) => {
    setActiveDishId(d.id)
    setSelected(d.provinceCode)
    setCameraCode(d.provinceCode)
  }

  /* ---------- panel content ---------- */
  const layout = wide ? 'side' : 'sheet'
  const mounted = [chapter - 1, chapter, chapter + 1].filter((i) => i >= 0 && i < TOTAL)
  const card = wide
    ? 'max-h-full overflow-auto rounded-lg border border-ink/10 bg-sand-light/95 p-6 shadow-[0_8px_24px_rgb(11_53_64/0.06)]'
    : 'h-full overflow-auto rounded-t-2xl border-t border-ink/10 bg-sand-light/95 px-5 pt-5 pb-8'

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
      <h2 id="journey-title" className="sr-only">
        {t('sections.journey')}
      </h2>
      <JourneyContext value={ctx}>
        <div ref={containerRef} className="relative">
          <div className="sticky top-0 h-svh min-h-[26rem] w-full overflow-hidden lg:min-h-[36rem]">
            <div ref={mapLayerRef} data-journey-map-layer="" className="absolute inset-0">
              {near ? (
                <VietnamMap
                  mode={explore ? 'explore' : 'journey'}
                  highlightCodes={DISH_PROVINCE_CODES}
                  activeCodes={activeCodes}
                  accents={accents}
                  pins={pins}
                  selectedCode={explore ? selected : null}
                  onSelect={
                    explore
                      ? (code) => {
                          setSelected(code)
                          if (code !== pinDish?.provinceCode) setActiveDishId(null)
                          if (!code) setCameraCode(null)
                        }
                      : undefined
                  }
                  focusInsets={wide ? WIDE_INSETS : NARROW_INSETS}
                  cameraLayer={<SteamTrail />}
                >
                  <JourneyDriver onChapter={setChapter} onExplore={onExplore} />
                  {explore ? <CameraFollow code={cameraCode} /> : null}
                </VietnamMap>
              ) : null}
            </div>

            {/* Panel area: intro card → chapter panels → explore panel, crossfading in one box. */}
            <div
              ref={panelRef}
              tabIndex={-1}
              data-lenis-prevent={explore || undefined}
              className={cn(
                'absolute z-(--z-panel) outline-none',
                // Side: 25rem + 1rem margin = the 416px right inset the camera frames around.
                wide ? 'top-24 right-4 bottom-6 w-[25rem]' : 'inset-x-0 top-[55%] bottom-0',
              )}
            >
              <PanelBox active={!explore && chapter < 0}>
                <div className={card}>
                  <p aria-hidden="true" className="font-display text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.15] font-bold text-teal-deep">
                    {t('sections.journey')}
                  </p>
                  <p className="mt-3 text-base leading-[1.6]">{s('intro')}</p>
                </div>
              </PanelBox>
              {/* Chapter panels animate their own enter / exit and go inert when inactive. */}
              {mounted.map((i) => (
                <div key={dishes[i].id} className={cn('pointer-events-none absolute', wide ? 'inset-0' : 'inset-x-0 bottom-0')}>
                  <ChapterPanel
                    dish={dishes[i]}
                    index={i}
                    total={TOTAL}
                    active={!explore && i === chapter}
                    layout={layout}
                    className="pointer-events-auto"
                  />
                </div>
              ))}
              <PanelBox active={explore}>
                <div className={card}>
                  <ExplorePanel selected={selected} activeDishId={activeDishId} onPickDish={pickDish} onClear={clearExplore} />
                </div>
              </PanelBox>
            </div>

            {/* HUD: chapter progress and the skip control. */}
            <div ref={hudRef} className="pointer-events-none absolute inset-0 z-(--z-hud)">
              <div
                className={cn(
                  'pointer-events-auto absolute',
                  wide ? 'top-1/2 left-4 -translate-y-1/2' : 'inset-x-0 bottom-[calc(45%+0.5rem)] flex justify-center',
                  !wide && explore && 'hidden',
                )}
              >
                <JourneyProgress
                  active={explore ? TOTAL - 1 : chapter}
                  total={TOTAL}
                  onJump={jumpTo}
                  variant={wide ? 'rail' : 'compact'}
                />
              </div>
              {explore ? null : (
                <button
                  type="button"
                  onClick={skip}
                  className={cn(
                    'pointer-events-auto absolute rounded-full border border-ink/15 bg-steam/90 px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-sand-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-deep',
                    wide ? 'bottom-6 left-6' : 'top-20 right-3',
                  )}
                >
                  {s('skip')}
                </button>
              )}
            </div>
          </div>

          {/* Beat spacers (features/journey/beats.ts). The first is the handoff hold. */}
          <div aria-hidden="true" className="pointer-events-none relative -mt-[100svh]">
            {BEATS.map((b, i) => (
              <Fragment key={i}>
                <div
                  ref={i === 0 ? holdRef : undefined}
                  data-beat=""
                  data-beat-kind={b.kind}
                  className="relative"
                  style={{ height: i === 0 ? (motion ? HOLD : `${b.heightSvh}svh`) : `${b.heightSvh}svh` }}
                />
                {b.transitSvh ? <div style={{ height: `${b.transitSvh}svh` }} /> : null}
              </Fragment>
            ))}
          </div>
        </div>
      </JourneyContext>
    </section>
  )
}

import { lazy, Suspense, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useNearViewport } from '@/features/map'
import { TERRAIN_PALETTE } from '@/features/terrain/contract'
import { StopLabels, TransitReadout } from '@/features/terrain/hud'
import { DishPanel } from '@/features/terrain/hud/DishPanel'
import { warmDishPhotos } from '@/features/terrain/hud/dish/labels'
import { TOUR_STEPS } from '@/features/terrain/tour'
import { useScrollTour } from '@/features/terrain/useScrollTour'

/** three.js scene: its own chunk, fetched only when the section nears the viewport. */
const TerrainScene = lazy(() => import('@/features/terrain/TerrainScene'))

/** Scroll length per tour step (the overview + one per dish), in svh. */
const STEP_SVH = 85

/*
 * The relief-map journey right after the hero intro: a tilted 3D map of Vietnam, pinned full-screen while the page
 * scrolls through the overview and the seven dishes (Vùng núi phía Bắc → Hà Nội ×4 → Nam Định → Sài Gòn).
 * The scroll scrubs the tour (useScrollTour): the camera flies and the words fade in as you scroll, and one wheel
 * or trackpad gesture moves at most one step, so a fast flick never skips a dish (client feedback 2026-12-15).
 *
 * Layout (2026-12-15: no full-screen wash over the map). Desktop: a flat content column on the left (solid ink,
 * one hairline at its edge) holds the place, the distance and the dish; the map fills the rest, clean, the stop
 * centred in it. Phones (< 768 px): the map fills the screen, the readout sits under the fixed header, the dish is
 * a flat sheet with a clear top edge at the bottom.
 */
export function TerrainSection() {
  const { t } = useTranslation()
  const sectionRef = useRef<HTMLElement>(null)
  const mapRef = useRef<HTMLDivElement>(null)
  const readoutRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const near = useNearViewport(sectionRef, '150%')
  const { step, api, onReady, initialCamera } = useScrollTour({
    section: sectionRef,
    map: mapRef,
    readout: readoutRef,
    panel: panelRef,
  })
  const dishId = step.beat?.dishId ?? null

  // Once the map is up, decode the dish photos in idle time: the first arrival at a stop then never stalls.
  const ready = api !== null
  useEffect(() => {
    if (!ready) return
    return warmDishPhotos(TOUR_STEPS.flatMap((s) => (s.beat ? [s.beat.dishId] : [])))
  }, [ready])

  return (
    <section
      ref={sectionRef}
      id="journey"
      aria-label={t('terrain.label')}
      data-header-theme="stage"
      className="relative"
      // One slice of STEP_SVH per step, plus the pinned screen itself.
      style={{ height: `${TOUR_STEPS.length * STEP_SVH + 100}svh`, backgroundColor: TERRAIN_PALETTE.bgOuter }}
    >
      <div className="sticky top-0 flex h-svh w-full overflow-hidden font-sans text-steam">
        {/* Content column (md+). On phones its two parts float over the map instead (absolute). */}
        <div className="pointer-events-none absolute inset-0 z-10 md:pointer-events-auto md:relative md:inset-auto md:flex md:w-[clamp(22rem,34vw,30rem)] md:shrink-0 md:flex-col md:border-r md:border-gold-pale/15 md:overflow-hidden md:bg-ink md:px-[clamp(2rem,3.2vw,3.25rem)] md:pt-[clamp(5.75rem,13vh,7.5rem)] md:pb-8">
          <div
            ref={readoutRef}
            className="absolute inset-x-5 top-[calc(4.5rem+env(safe-area-inset-top)+0.75rem)] md:static"
          >
            <TransitReadout step={step} duration={1.8} align="start" />
          </div>
          <div
            ref={panelRef}
            className="pointer-events-auto absolute inset-x-0 bottom-0 md:static md:mt-[clamp(1.25rem,3.5vh,2.25rem)] md:min-h-0"
          >
            <DishPanel dishId={dishId} stopId={step.stop?.id ?? null} />
          </div>
        </div>

        <div
          ref={mapRef}
          className="relative min-w-0 flex-1"
          style={{
            backgroundImage: `radial-gradient(ellipse 85% 75% at 50% 42%, ${TERRAIN_PALETTE.bgInner}, ${TERRAIN_PALETTE.bgOuter})`,
          }}
        >
          {near ? (
            <Suspense fallback={null}>
              <TerrainScene onReady={onReady} initialCamera={initialCamera} className="absolute inset-0" />
            </Suspense>
          ) : null}
          <StopLabels api={api} activeId={step.stop?.id ?? null} />
        </div>
      </div>
    </section>
  )
}

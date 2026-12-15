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
 * Layout: the map fills the screen, with no wash or grain over it (client feedback 2026-12-15). Desktop: dish
 * panel in the left third, the readout top-right under the header, the stop framed right of centre. Phones
 * (< 768 px): readout at the top under the fixed header, the dish panel as a compact bottom sheet.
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
      <div
        className="sticky top-0 h-svh w-full overflow-hidden font-sans text-steam"
        style={{
          backgroundImage: `radial-gradient(ellipse 85% 75% at 50% 42%, ${TERRAIN_PALETTE.bgInner}, ${TERRAIN_PALETTE.bgOuter})`,
        }}
      >
        <div ref={mapRef} className="absolute inset-0">
          {near ? (
            <Suspense fallback={null}>
              <TerrainScene onReady={onReady} initialCamera={initialCamera} className="size-full" />
            </Suspense>
          ) : null}
        </div>

        <StopLabels api={api} activeId={step.stop?.id ?? null} />

        {/* Full-screen layers, faded by the scroll (useScrollTour); the words inside are placed as before. */}
        <div ref={panelRef} className="pointer-events-none absolute inset-0">
          <DishPanel
            dishId={dishId}
            stopId={step.stop?.id ?? null}
            className="absolute inset-x-5 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] md:inset-x-auto md:top-20 md:bottom-0 md:my-auto md:h-fit md:max-h-[calc(100%-6rem)] md:left-[clamp(1.25rem,4vw,4rem)] md:w-[min(400px,32vw)]"
          />
        </div>

        <div ref={readoutRef} className="pointer-events-none absolute inset-0">
          <TransitReadout
            step={step}
            duration={1.8}
            align={step.stop ? 'end' : 'start'}
            className={
              step.stop
                ? 'absolute inset-x-5 top-[calc(4.5rem+env(safe-area-inset-top)+0.75rem)] md:inset-x-auto md:top-[clamp(7rem,15vh,9.5rem)] md:right-[clamp(1.5rem,5vw,5rem)]'
                : 'absolute inset-x-5 top-[calc(4.5rem+env(safe-area-inset-top)+0.75rem)] md:inset-x-auto md:top-1/2 md:left-[clamp(1.75rem,6vw,5.5rem)] md:-translate-y-1/2'
            }
          />
        </div>
      </div>
    </section>
  )
}

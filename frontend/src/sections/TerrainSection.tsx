import { lazy, Suspense, useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useNearViewport } from '@/features/map'
import { ApproachSteam } from '@/features/terrain/ApproachSteam'
import { TERRAIN_PALETTE } from '@/features/terrain/contract'
import { StopLabels, TransitReadout } from '@/features/terrain/hud'
import { DishPanel } from '@/features/terrain/hud/DishPanel'
import { TourCue } from '@/features/terrain/hud/TourCue'
import { scrollToTarget } from '@/lib/scroll'
import { warmDishPhotos } from '@/features/terrain/hud/dish/labels'
import { TOUR_STEPS } from '@/features/terrain/tour'
import { APPROACH_SLICES, EXIT_SLICES, REST, STEP_SVH, useScrollTour } from '@/features/terrain/useScrollTour'

/** three.js scene: its own chunk, fetched only when the section nears the viewport. */
const TerrainScene = lazy(() => import('@/features/terrain/TerrainScene'))

/** Approach scroll (svh) over which the header stays in its "mist" look, while the steam is dense under it. */
const STEAM_HEADER_SVH = APPROACH_SLICES * STEP_SVH * 0.4

/*
 * The relief-map journey right after the video hero's event intro: a tilted 3D map of Vietnam, pinned full-screen
 * while the page scrolls through the overview and the seven dishes (Vùng núi phía Bắc → Hà Nội ×4 → Nam Định →
 * Sài Gòn). The scroll scrubs the tour (useScrollTour): the camera flies and the words fade in as you scroll,
 * exactly as far as you scroll, and stop when the scroll stops (client feedback 2026-12-17).
 *
 * Way in (option A, 2026-12-16): the event intro (HeroSection) is held still while this section comes up over it,
 * transparent; meanwhile steam wells up from the bottom of the screen and fills it (ApproachSteam). Under the full
 * steam this screen turns on, then the steam thins as the camera comes down through it onto the overview
 * (useScrollTour "Approach", ApproachSteam). The `#journey` anchor sits
 * where the overview comes to rest, so a jump to it (header links) lands on the map, not in the steam.
 *
 * Way out: after the last dish the words fade, the camera lifts off and the map dims towards teal-night (the exit
 * layer), the colour of the kitchen's opening panel. Desktop: the kitchen overlaps the end of this section and its
 * opening panel slides in from the left over that colour during the exit. Phones: the kitchen comes up into the
 * same colour. No edge either way.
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
  const steamRef = useRef<HTMLDivElement>(null)
  const screenRef = useRef<HTMLDivElement>(null)
  const exitRef = useRef<HTMLDivElement>(null)
  const near = useNearViewport(sectionRef, '150%')
  const { stepIndex, step, api, onReady, initialCamera } = useScrollTour({
    section: sectionRef,
    map: mapRef,
    readout: readoutRef,
    panel: panelRef,
    steam: [steamRef],
    screen: screenRef,
    exit: exitRef,
  })
  const dishId = step.beat?.dishId ?? null

  /** Page y where tour step `k` rests (k = TOUR_STEPS.length: the end of the way out, on to the kitchen). */
  const stepY = useCallback((k: number) => {
    const el = sectionRef.current
    if (!el) return null
    const top = el.getBoundingClientRect().top + window.scrollY
    // The section is sized in svh (see its height below): measure one svh from it.
    const svh = el.offsetHeight / ((APPROACH_SLICES + TOUR_STEPS.length + EXIT_SLICES) * STEP_SVH + 100)
    const slices = k >= TOUR_STEPS.length ? APPROACH_SLICES + TOUR_STEPS.length + EXIT_SLICES : APPROACH_SLICES + k + REST
    return top + slices * STEP_SVH * svh
  }, [])

  /** A stop's pin was clicked: on to its first dish. */
  const goToStop = useCallback(
    (stopId: string) => {
      const k = TOUR_STEPS.findIndex((s) => s.stop?.id === stopId)
      const y = k < 0 ? null : stepY(k)
      if (y !== null) scrollToTarget(y)
    },
    [stepY],
  )

  // Once the map is up, decode the dish photos in idle time: the first arrival at a stop then never stalls.
  const ready = api !== null
  useEffect(() => {
    if (!ready) return
    return warmDishPhotos(TOUR_STEPS.flatMap((s) => (s.beat ? [s.beat.dishId] : [])))
  }, [ready])

  return (
    <section
      ref={sectionRef}
      aria-label={t('terrain.label')}
      data-header-theme="stage"
      className="relative"
      // One slice of STEP_SVH per step, per approach slice and per exit slice, plus the pinned screen itself.
      style={{
        height: `${(APPROACH_SLICES + TOUR_STEPS.length + EXIT_SLICES) * STEP_SVH + 100}svh`,
        // No background of its own: while it comes up, the event intro held behind it shows through (the steam
        // forms over that); the pinned screen below has its own.
      }}
    >
      {/* Anchor for "#journey": where the overview comes to rest, past the approach */}
      <div
        id="journey"
        className="pointer-events-none absolute inset-x-0 h-px"
        style={{ top: `${(APPROACH_SLICES + REST) * STEP_SVH}svh` }}
      />
      {/* Dark header text, no bar, while dense steam is under it (innermost mark wins over the section's) */}
      <div
        aria-hidden="true"
        data-header-theme="mist"
        className="pointer-events-none absolute inset-x-0 top-[-40svh]"
        style={{ height: `${40 + STEAM_HEADER_SVH}svh` }}
      />
      <ApproachSteam ref={steamRef} />

      <div
        ref={screenRef}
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

        <StopLabels api={api} activeId={step.stop?.id ?? null} onSelect={goToStop} avoid={readoutRef} />

        {/* Full-screen layers, faded by the scroll (useScrollTour); the words inside are placed as before. */}
        <div ref={panelRef} className="pointer-events-none absolute inset-0">
          <DishPanel
            dishId={dishId}
            stopId={step.stop?.id ?? null}
            scrubbed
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

        {/* Keep going: scroll or click on to the next step (under the exit layer, so it dims away with the map) */}
        <TourCue stepIndex={stepIndex} steps={TOUR_STEPS.length} stepY={stepY} />

        {/* Way out: the map dims into the kitchen's opening colour (--exit-dim follows the scroll, useScrollTour) */}
        <div
          ref={exitRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-teal-night"
          style={{ opacity: 'var(--exit-dim, 0)', visibility: 'hidden' }}
        />
      </div>
    </section>
  )
}

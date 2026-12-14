import { lazy, Suspense, useRef } from 'react'

import { useNearViewport } from '@/features/map'
import { TERRAIN_PALETTE } from '@/features/terrain/contract'
import { LatitudeTicks, StopLabels, TransitReadout } from '@/features/terrain/hud'
import { DishPanel } from '@/features/terrain/hud/DishPanel'
import { TOUR_STEPS } from '@/features/terrain/tour'
import { useTerrainTour } from '@/features/terrain/useTerrainTour'
import { ScrollTrigger, useGSAP } from '@/lib/gsap'

/** three.js scene: its own chunk, fetched only when the section nears the viewport. */
const TerrainScene = lazy(() => import('@/features/terrain/TerrainScene'))

/** Scroll length per tour step (the overview + one per dish), in svh. */
const STEP_SVH = 90

/*
 * The relief-map journey right after the hero intro (client brief 2026-12-15): a tilted 3D map of Vietnam with
 * gold contours, pinned full-screen while the page scrolls through the overview and the seven dishes
 * (Vùng núi phía Bắc → Hà Nội ×4 → Nam Định → Sài Gòn). Scroll position picks the step; the camera then flies on
 * its own time (it is not scrubbed), so a fast scroll never drags the map around.
 * Same scene and HUD as /dev/terrain, without the dev toolbar.
 */
export function TerrainSection() {
  const sectionRef = useRef<HTMLElement>(null)
  const near = useNearViewport(sectionRef, '150%')
  const tour = useTerrainTour(0)
  const { go } = tour

  useGSAP(
    () => {
      const n = TOUR_STEPS.length
      const st = ScrollTrigger.create({
        trigger: sectionRef.current,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: (self) => go(Math.min(n - 1, Math.floor(self.progress * n))),
      })
      return () => st.kill()
    },
    { scope: sectionRef, dependencies: [go] },
  )

  const { step, api, flight, onReady, initialCamera } = tour
  const dishId = step.beat?.dishId ?? null

  return (
    <section
      ref={sectionRef}
      aria-label="Phở journey map"
      className="relative"
      style={{ height: `${TOUR_STEPS.length * STEP_SVH + 10}svh`, backgroundColor: TERRAIN_PALETTE.bgOuter }}
    >
      <div
        className="sticky top-0 h-svh w-full overflow-hidden font-sans text-steam"
        style={{
          backgroundImage: `radial-gradient(ellipse 85% 75% at 50% 42%, ${TERRAIN_PALETTE.bgInner}, ${TERRAIN_PALETTE.bgOuter})`,
        }}
      >
        <div className="absolute inset-0">
          {near ? (
            <Suspense fallback={null}>
              <TerrainScene onReady={onReady} initialCamera={initialCamera} className="size-full" />
            </Suspense>
          ) : null}
        </div>

        {/* Edge vignette: keeps the HUD readable where the relief runs off the screen. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 75% 70% at 50% 46%, transparent 50%, rgb(11 53 64 / 0.55) 100%), linear-gradient(to bottom, rgb(11 53 64 / 0.45), transparent 18%, transparent 80%, rgb(11 53 64 / 0.5))',
          }}
        />

        <StopLabels api={api} activeId={step.stop?.id ?? null} />
        <LatitudeTicks api={api} className="max-md:hidden" />

        {/* Desktop: left third, vertically centred (the stop is framed right of centre). Mobile: along the bottom. */}
        <DishPanel
          dishId={dishId}
          stopId={step.stop?.id ?? null}
          className="absolute inset-x-4 bottom-4 md:inset-x-auto md:top-1/2 md:bottom-auto md:left-[clamp(1.25rem,4vw,4rem)] md:w-[min(400px,32vw)] md:-translate-y-1/2"
        />

        {step.stop ? (
          <TransitReadout
            step={step}
            duration={flight}
            className="absolute top-[clamp(6rem,13vh,8rem)] right-4 whitespace-nowrap md:right-[clamp(8.5rem,11vw,11rem)]"
          />
        ) : (
          <TransitReadout
            step={step}
            duration={flight}
            compact
            className="absolute top-1/2 left-[clamp(1.75rem,5vw,4.5rem)] -translate-y-1/2"
          />
        )}
      </div>
    </section>
  )
}

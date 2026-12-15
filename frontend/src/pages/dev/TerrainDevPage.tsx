import { type ComponentType, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'

import {
  DEFAULT_PARAMS,
  type TerrainParams,
  type TerrainSceneApi,
  type TerrainSceneProps,
  TERRAIN_PALETTE,
} from '@/features/terrain/contract'
import { DevControls, HudLogo, StopLabels, TransitReadout } from '@/features/terrain/hud'
import { DishPanel } from '@/features/terrain/hud/DishPanel'
import { findStep, flightDuration, flyCamera, haversineKm, stepCamera, TOUR_STEPS, type TourStep } from '@/features/terrain/tour'
import { prefersReducedMotion } from '@/lib/motion'

/*
 * Dev-only prototype of the tilted 3D relief map (route /dev/terrain, registered by the lead in App.tsx).
 * Full-screen three.js terrain (TerrainScene, lazy) with the same HUD as the home page section (silk grain and
 * vignette, soft stop labels, the dish panel, the editorial readout) plus the wordmark and the dev toolbar. The tour is the overview then one beat per dish (←/→, Prev / Next, Overview,
 * Auto every 6 s); the dishes of one stop share its camera, so stepping between them does not move the map.
 * Query: ?mock=1 uses the 2D mock scene, ?stop=<stop id | overview> opens that stop's first dish,
 * ?beat=<dish id> opens that dish, ?auto=1 starts the tour.
 * Toolbar labels are English on purpose: this page never ships.
 */

type SceneComponent = ComponentType<TerrainSceneProps>

/*
 * The real scene is found by glob rather than a plain import(): while TerrainScene.tsx does not exist yet the
 * glob is simply empty (a missing import() target would break the whole dev app), and the page uses the mock.
 */
const realSceneModules = import.meta.glob<{ default: SceneComponent }>('../../features/terrain/TerrainScene.tsx')
const loadRealScene = Object.values(realSceneModules)[0]
const TerrainScene = loadRealScene ? lazy(loadRealScene) : null
const MockTerrainScene = lazy(() => import('@/features/terrain/hud/MockTerrainScene'))

const AUTO_MS = 6000

function stepLabel(s: TourStep, dishName: string): string {
  const n = String(s.stopIndex + 1).padStart(2, '0')
  return s.stop ? `${n} · ${s.stop.name} — ${dishName}` : `${n} · Overview`
}

const viewportAspect = () => window.innerWidth / Math.max(1, window.innerHeight)

/** Marker + province highlight for a step. setHighlightProvinces is guarded while the real scene catches up. */
function markStep(a: TerrainSceneApi, s: TourStep) {
  a.setActiveStop(s.stop?.id ?? null)
  if (typeof a.setHighlightProvinces === 'function') a.setHighlightProvinces(s.stop ? [s.stop.provinceCode] : [])
}

function isTypingTarget(t: EventTarget | null): boolean {
  return t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
}

export default function TerrainDevPage() {
  const [search] = useSearchParams()
  const useMock = search.get('mock') === '1' || !TerrainScene
  const Scene = useMock ? MockTerrainScene : (TerrainScene as SceneComponent)

  // Read once: the first shot and the scene's initial state.
  const [initialStep] = useState(() => Math.max(0, findStep({ stop: search.get('stop'), beat: search.get('beat') })))
  const [stepIndex, setStepIndex] = useState(initialStep)
  const [auto, setAuto] = useState(() => search.get('auto') === '1')
  const [params, setParamsState] = useState<TerrainParams>(DEFAULT_PARAMS)
  const [api, setApi] = useState<TerrainSceneApi | null>(null)
  /** Length of the current flight (s): the readout counts over the same time. 0 = jump. */
  const [flight, setFlight] = useState(0)

  const apiRef = useRef<TerrainSceneApi | null>(null)
  const stepRef = useRef(initialStep)
  const paramsRef = useRef(params)
  const tweenRef = useRef<ReturnType<typeof flyCamera>>(null)

  const go = useCallback((next: number) => {
    const n = (next + TOUR_STEPS.length) % TOUR_STEPS.length
    const sameStop = TOUR_STEPS[stepRef.current].stop === TOUR_STEPS[n].stop
    stepRef.current = n
    setStepIndex(n)
    const a = apiRef.current
    if (!a) return
    markStep(a, TOUR_STEPS[n])
    // Another dish of the same stop: the camera stays (a flight already under way simply finishes).
    if (sameStop) return
    const to = stepCamera(TOUR_STEPS[n], viewportAspect())
    const duration = prefersReducedMotion() ? 0 : flightDuration(haversineKm(a.getCamera(), to))
    setFlight(duration)
    tweenRef.current?.kill()
    tweenRef.current = flyCamera(a, to, {
      duration,
      onComplete: () => {
        tweenRef.current = null
      },
    })
  }, [])

  const onReady = useCallback((a: TerrainSceneApi | null) => {
    apiRef.current = a
    setApi(a)
    if (!a) {
      tweenRef.current?.kill()
      return
    }
    const step = TOUR_STEPS[stepRef.current]
    a.setCamera(stepCamera(step, viewportAspect()))
    a.setParams(paramsRef.current)
    markStep(a, step)
  }, [])

  // Reframe on resize (the stop's screen position depends on the aspect), unless a flight is under way.
  useEffect(() => {
    const onResize = () => {
      const a = apiRef.current
      if (a && !tweenRef.current) a.setCamera(stepCamera(TOUR_STEPS[stepRef.current], viewportAspect()))
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const onParams = useCallback((p: Partial<TerrainParams>) => {
    setParamsState((prev) => {
      const next = { ...prev, ...p }
      paramsRef.current = next
      return next
    })
    apiRef.current?.setParams(p)
  }, [])

  // ← / → step through the tour (not while a slider or field has focus: arrows belong to it).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || isTypingTarget(e.target)) return
      if (e.key === 'ArrowRight') go(stepRef.current + 1)
      else if (e.key === 'ArrowLeft') go(stepRef.current - 1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go])

  // Auto-tour: next shot AUTO_MS after every arrival (any manual step restarts the wait).
  useEffect(() => {
    if (!auto || !api) return
    const t = window.setTimeout(() => go(stepRef.current + 1), AUTO_MS)
    return () => window.clearTimeout(t)
  }, [auto, api, stepIndex, go])

  useEffect(() => () => void tweenRef.current?.kill(), [])

  const step = TOUR_STEPS[stepIndex]
  const { t } = useTranslation('dishes', { useSuspense: false })
  const dishId = step.beat?.dishId ?? null
  const dishName = dishId ? t(`${dishId}.name` as 'pho-ha-noi.name', { defaultValue: '' }) || dishId : ''

  return (
    <main
      className="relative h-svh w-full overflow-hidden font-sans text-steam"
      style={{
        backgroundColor: TERRAIN_PALETTE.bgOuter,
        backgroundImage: `radial-gradient(ellipse 85% 75% at 50% 42%, ${TERRAIN_PALETTE.bgInner}, ${TERRAIN_PALETTE.bgOuter})`,
      }}
    >
      <div className="absolute inset-0">
        <Suspense fallback={null}>
          {/* key: switching mock ↔ real remounts, which hands over a fresh api. */}
          <Scene
            key={useMock ? 'mock' : 'real'}
            onReady={onReady}
            initialCamera={stepCamera(TOUR_STEPS[initialStep], viewportAspect())}
            initialParams={DEFAULT_PARAMS}
            className="size-full"
          />
        </Suspense>
      </div>

      <StopLabels api={api} activeId={step.stop?.id ?? null} />

      <HudLogo className="absolute top-6 left-7 sm:top-8 sm:left-10" />

      {/* Floats over the full-screen map here, on a flat card (the home page puts it in a solid content column). */}
      <DishPanel
        dishId={dishId}
        stopId={step.stop?.id ?? null}
        className="absolute inset-x-5 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:inset-x-auto md:top-[calc(50%+2.5rem)] md:bottom-auto md:left-[clamp(1.25rem,4vw,4rem)] md:w-[min(400px,32vw)] md:-translate-y-1/2 md:rounded-2xl md:border md:border-gold-pale/15 md:bg-ink md:p-6"
      />

      <TransitReadout
        step={step}
        duration={flight}
        align={step.stop ? 'end' : 'start'}
        className={
          step.stop
            ? 'absolute inset-x-5 top-[calc(4.5rem+env(safe-area-inset-top)+0.75rem)] md:inset-x-auto md:top-[clamp(7rem,15vh,9.5rem)] md:right-[clamp(1.5rem,5vw,5rem)]'
            : 'absolute inset-x-5 top-[calc(4.5rem+env(safe-area-inset-top)+0.75rem)] md:inset-x-auto md:top-1/2 md:left-[clamp(1.75rem,6vw,5.5rem)] md:-translate-y-1/2'
        }
      />

      <DevControls
        className="absolute bottom-3 left-1/2 -translate-x-1/2"
        stepLabel={stepLabel(step, dishName)}
        onPrev={() => go(stepRef.current - 1)}
        onNext={() => go(stepRef.current + 1)}
        onOverview={() => go(0)}
        isOverview={stepIndex === 0}
        auto={auto}
        onAuto={setAuto}
        params={params}
        onParams={onParams}
        sceneName={useMock ? 'mock scene' : 'three.js scene'}
      />
    </main>
  )
}

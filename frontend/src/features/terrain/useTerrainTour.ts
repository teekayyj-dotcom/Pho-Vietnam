import { useCallback, useEffect, useRef, useState } from 'react'

import { prefersReducedMotion } from '@/lib/motion'

import { DEFAULT_PARAMS, type TerrainSceneApi } from './contract'
import { flightDuration, flyCamera, haversineKm, stepCamera, TOUR_STEPS, type TourStep } from './tour'

const viewportAspect = () => window.innerWidth / Math.max(1, window.innerHeight)

/** Marker + province highlight for a step. */
function markStep(a: TerrainSceneApi, s: TourStep) {
  a.setActiveStop(s.stop?.id ?? null)
  a.setHighlightProvinces(s.stop ? [s.stop.provinceCode] : [])
}

export interface TerrainTour {
  stepIndex: number
  step: TourStep
  api: TerrainSceneApi | null
  /** Length of the current flight (s), so the readout counts over the same time. 0 = jump. */
  flight: number
  /** Go to a tour step (clamped, not wrapped). Dishes of the same stop keep the camera. */
  go: (index: number) => void
  /** Pass to <TerrainScene onReady>. */
  onReady: (api: TerrainSceneApi | null) => void
  /** Pass to <TerrainScene initialCamera>. */
  initialCamera: ReturnType<typeof stepCamera>
}

/**
 * Tour state for a mounted TerrainScene: the current step, camera flights between stops, marker + province
 * highlight, and reframing on resize. The caller decides what moves the tour (scroll on the home page, keys and
 * buttons on /dev/terrain).
 */
export function useTerrainTour(initialStep = 0): TerrainTour {
  const [stepIndex, setStepIndex] = useState(initialStep)
  const [api, setApi] = useState<TerrainSceneApi | null>(null)
  const [flight, setFlight] = useState(0)
  const [initialCamera] = useState(() => stepCamera(TOUR_STEPS[initialStep], viewportAspect()))

  const apiRef = useRef<TerrainSceneApi | null>(null)
  const stepRef = useRef(initialStep)
  const tweenRef = useRef<ReturnType<typeof flyCamera>>(null)

  const go = useCallback((next: number) => {
    const n = Math.min(TOUR_STEPS.length - 1, Math.max(0, next))
    if (n === stepRef.current) return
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
    // The scene may mount after the tour has moved (it loads lazily): jump to where the tour is now.
    const step = TOUR_STEPS[stepRef.current]
    a.setCamera(stepCamera(step, viewportAspect()))
    a.setParams(DEFAULT_PARAMS)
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

  useEffect(() => () => void tweenRef.current?.kill(), [])

  return { stepIndex, step: TOUR_STEPS[stepIndex], api, flight, go, onReady, initialCamera }
}

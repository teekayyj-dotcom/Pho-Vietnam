import { useEffect, useRef } from 'react'

import type { TerrainSceneApi } from '../contract'

/**
 * Run `cb` after every frame the scene renders, while mounted (and while `active`). The latest callback is always
 * used, so callers can close over props without resubscribing. For HUD elements that follow the 3D scene: they write
 * styles straight to DOM refs instead of re-rendering React. Driven by the scene's own loop (api.onFrame), not a
 * separate requestAnimationFrame, so labels and ticks move in the same frame as the map and never trail it.
 */
export function useFrame(api: TerrainSceneApi | null, cb: () => void, active = true): void {
  const cbRef = useRef(cb)
  useEffect(() => {
    cbRef.current = cb
  })

  useEffect(() => {
    if (!active || !api) return
    // A scene without onFrame (older build, hot reload mid-edit): fall back to a separate rAF loop.
    if (typeof api.onFrame === 'function') return api.onFrame(() => cbRef.current())
    let raf = 0
    const tick = () => {
      cbRef.current()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [api, active])
}

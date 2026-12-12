import { useMemo } from 'react'

import { type Bounds, unionBounds } from './bounds'
import type { CameraState, FrameOptions } from './camera'
import { useMapContext } from './MapContext'

/**
 * Zoom-to-region helpers for code running inside `<VietnamMap>` (children or camera layer):
 * `frameProvinces(['01'])` → a camera state; `flyTo(state)` animates it with GSAP; `jumpTo` snaps.
 */
export function useMapCamera() {
  const { camera, frame } = useMapContext()

  return useMemo(() => {
    const provinceBounds = (codes: readonly string[]): Bounds | null => {
      const feats = frame.provinces.filter((f) => codes.includes(f.id))
      return feats.length ? unionBounds(feats.map((f) => frame.path.bounds(f) as Bounds)) : null
    }
    /** Base-px span of `deg` degrees of latitude near the middle of the country. */
    const degSpan = (deg: number) => {
      const a = frame.projection([106, 16]) ?? [0, 0]
      const b = frame.projection([106, 16 + deg]) ?? [0, 0]
      return Math.abs(a[1] - b[1])
    }
    const archipelagoBounds = frame.archipelagos.map((a) => a.bounds)

    return {
      camera,
      provinceBounds,
      degSpan,
      frameBounds: (b: Bounds, opts?: FrameOptions): CameraState => camera.frame(b, opts),
      /** Frame one or more provinces (with a minimum span so small ones keep some context). */
      frameProvinces: (codes: readonly string[], opts?: FrameOptions): CameraState => {
        const b = provinceBounds(codes)
        return b ? camera.frame(b, { minSpan: degSpan(2.4), ...opts }) : camera.home()
      },
      /**
       * Frame provinces together with Hoàng Sa and Trường Sa (or their insets): e.g. the long
       * Nam Định → Pleiku transit, so the archipelagos join the story (architecture §9.1).
       */
      frameWithArchipelagos: (codes: readonly string[], opts?: FrameOptions): CameraState => {
        const b = provinceBounds(codes)
        return camera.frame(unionBounds(b ? [b, ...archipelagoBounds] : archipelagoBounds), { fill: 0.92, ...opts })
      },
      /** Frame lon/lat points, e.g. the dish anchors of one city cluster (with `minSpan` / `maxK` to taste). */
      framePoints: (points: readonly (readonly [number, number])[], opts?: FrameOptions): CameraState => {
        const px = points.map((p) => frame.projection([p[0], p[1]])).filter((p): p is [number, number] => !!p)
        if (!px.length) return camera.home()
        const xs = px.map((p) => p[0])
        const ys = px.map((p) => p[1])
        return camera.frame(
          [
            [Math.min(...xs), Math.min(...ys)],
            [Math.max(...xs), Math.max(...ys)],
          ],
          opts,
        )
      },
      home: () => camera.home(),
      flyTo: (s: CameraState, duration?: number) => camera.tweenTo(s, { duration }),
      jumpTo: (s: CameraState) => {
        camera.kill()
        camera.apply(s)
      },
    }
  }, [camera, frame])
}

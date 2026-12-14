import { useRef } from 'react'

import { cn } from '@/lib/utils'

import type { TerrainSceneApi } from '../contract'
import { formatLat } from '../tour'
import { useFrame } from './useFrame'

/*
 * Right-edge latitude column. Every frame each parallel (8°…24°, every 2°) is projected at the camera's
 * longitude (sea level) so its tick sits where that latitude crosses the middle of the tilted map; the
 * camera target's latitude is the highlighted reading. Ticks hide off canvas and fade near the highlight.
 */

const LATS = Array.from({ length: 9 }, (_, i) => 8 + i * 2)
/** Keep ticks this far (px) from the top / bottom edge. */
const EDGE = 28
/** Integer ticks fade out inside this distance (px) of the highlighted reading. */
const CLEAR = 30

export interface LatitudeTicksProps {
  api: TerrainSceneApi | null
  className?: string
}

export function LatitudeTicks({ api, className }: LatitudeTicksProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const tickRefs = useRef<(HTMLDivElement | null)[]>([])
  const currentRef = useRef<HTMLDivElement>(null)
  const currentLabelRef = useRef<HTMLSpanElement>(null)

  useFrame(api, () => {
    const root = rootRef.current
    if (!api || !root) return
    const h = root.clientHeight
    const cam = api.getCamera()

    const cur = api.project(cam.lon, cam.lat, 0)
    const curY = cur.y
    const curOn = cur.visible && curY > EDGE && curY < h - EDGE
    const curEl = currentRef.current
    if (curEl) {
      curEl.style.transform = `translate3d(0, ${curY.toFixed(1)}px, 0)`
      curEl.style.opacity = curOn ? '1' : '0'
    }
    const label = formatLat(cam.lat)
    if (currentLabelRef.current && currentLabelRef.current.textContent !== label) {
      currentLabelRef.current.textContent = label
    }

    LATS.forEach((lat, i) => {
      const el = tickRefs.current[i]
      if (!el) return
      const p = api.project(cam.lon, lat, 0)
      const on = p.visible && p.y > EDGE && p.y < h - EDGE
      const near = curOn ? Math.min(1, Math.abs(p.y - curY) / CLEAR) : 1
      el.style.transform = `translate3d(0, ${p.y.toFixed(1)}px, 0)`
      el.style.opacity = on ? String(near * near) : '0'
    })
  }, api !== null)

  return (
    <div
      ref={rootRef}
      aria-hidden
      className={cn('pointer-events-none absolute inset-y-0 right-0 w-32 select-none', className)}
    >
      {/* Hairline spine the ticks hang off. */}
      <div className="absolute inset-y-[8%] right-[1.6rem] w-px bg-linear-to-b from-transparent via-teal-wash/20 to-transparent" />

      {LATS.map((lat, i) => (
        <div
          key={lat}
          ref={(el) => {
            tickRefs.current[i] = el
          }}
          className="absolute top-0 right-[1.6rem] flex -translate-y-1/2 items-center gap-2 opacity-0 will-change-transform"
        >
          <span className="font-mono text-[0.7rem] tracking-[0.02em] text-teal-wash/55">{formatLat(lat, 0)}</span>
          <span className="h-px w-2.5 bg-teal-wash/45" />
        </div>
      ))}

      <div
        ref={currentRef}
        className="absolute top-0 right-[1.6rem] flex -translate-y-1/2 items-center gap-2 opacity-0 transition-opacity duration-300 will-change-transform"
      >
        <span
          ref={currentLabelRef}
          className="font-mono text-[0.78rem] tracking-[0.02em] whitespace-nowrap text-gold-pale"
          style={{ textShadow: '0 0 12px rgb(11 53 64 / 0.9)' }}
        />
        <span className="h-px w-6 bg-gold" />
        <span className="absolute top-1/2 -right-[3.5px] size-[7px] -translate-y-1/2 rounded-full border border-gold bg-ink" />
      </div>
    </div>
  )
}

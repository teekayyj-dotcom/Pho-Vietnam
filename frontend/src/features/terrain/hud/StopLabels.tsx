import { useRef } from 'react'

import { cn } from '@/lib/utils'

import { type TerrainSceneApi, TERRAIN_STOPS } from '../contract'
import { useFrame } from './useFrame'

/*
 * Small caps labels pinned next to each stop marker (api.project every frame, ground elevation from the
 * heightmap). The active stop is brighter; the others recede. Hà Nội and Nam Định sit 75 km apart, so their
 * labels take opposite sides.
 */

const SIDE: Record<string, 'left' | 'right'> = {
  'vung-nui-phia-bac': 'right',
  'ha-noi': 'left',
  'nam-dinh': 'right',
  'sai-gon': 'right',
}
/** Gap (px) between the marker and its label. */
const GAP = 24

export interface StopLabelsProps {
  api: TerrainSceneApi | null
  activeId: string | null
  className?: string
}

export function StopLabels({ api, activeId, className }: StopLabelsProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const refs = useRef<(HTMLDivElement | null)[]>([])

  useFrame(api, () => {
    const root = rootRef.current
    if (!api || !root) return
    const w = root.clientWidth
    const h = root.clientHeight
    TERRAIN_STOPS.forEach((s, i) => {
      const el = refs.current[i]
      if (!el) return
      const p = api.project(s.lon, s.lat)
      const on = p.visible && p.x > 0 && p.x < w - 48 && p.y > 0 && p.y < h
      el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`
      el.style.visibility = on ? 'visible' : 'hidden'
    })
  }, api !== null)

  return (
    <div ref={rootRef} aria-hidden className={cn('pointer-events-none absolute inset-0 select-none', className)}>
      {TERRAIN_STOPS.map((s, i) => {
        const active = s.id === activeId
        const left = SIDE[s.id] === 'left'
        return (
          <div
            key={s.id}
            ref={(el) => {
              refs.current[i] = el
            }}
            className="invisible absolute top-0 left-0 will-change-transform"
          >
            <div
              className={cn(
                'absolute top-0 flex -translate-y-1/2 items-baseline gap-1.5 rounded-sm px-1.5 py-0.5 whitespace-nowrap transition-[opacity,color] duration-700',
                left ? 'right-0 flex-row-reverse' : 'left-0',
                active ? 'opacity-100' : 'opacity-90',
              )}
              // Ink chip: the labels sit on the glowing coast / bright contours, text-shadow alone is not enough.
              style={{ ...(left ? { marginRight: GAP } : { marginLeft: GAP }), backgroundColor: 'rgb(11 53 64 / 0.6)' }}
            >
              <span className={cn('font-mono text-[0.62rem]', active ? 'text-gold' : 'text-teal-wash/80')}>
                {String(i + 1).padStart(2, '0')}
              </span>
              <span
                className={cn(
                  'font-caps text-[0.66rem] font-medium tracking-[0.24em] uppercase',
                  active ? 'text-steam' : 'text-teal-wash',
                )}
                style={{ textShadow: '0 0 10px rgb(11 53 64), 0 0 3px rgb(11 53 64)' }}
                lang="vi"
              >
                {s.name}
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

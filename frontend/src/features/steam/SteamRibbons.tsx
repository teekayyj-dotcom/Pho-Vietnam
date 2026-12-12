import { useId } from 'react'

import type { SteamSet } from './ribbons'

export interface SteamRibbonsProps {
  set: SteamSet
  /**
   * `stage`: plain warm-white steam over teal, with a faint teal underlay for depth.
   * `light`: same, the underlay helps the white read on cream.
   */
  tone?: 'stage' | 'light'
  className?: string
}

/**
 * Silky steam ribbons (architecture §7.5), rendered as an SVG `<g>` to place inside a parent `<svg>`
 * that shares the set's coordinate system. Presentational only: the parent orchestrates the motion via
 * the data hooks below (see `steamMotion.ts`).
 *
 * - `[data-steam-ribbon]` one group per ribbon, `data-origin` = its base point (sway origin)
 * - `[data-steam-thread]` every stroke (core and underlay), drawn from the base upward
 *
 * Fully drawn and still by default, which is exactly the reduced-motion state.
 */
export function SteamRibbons({ set, tone = 'stage', className }: SteamRibbonsProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const coreId = `${uid}-core`
  const underId = `${uid}-under`
  const underOpacity = tone === 'stage' ? 0.4 : 0.5

  return (
    <g className={className} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        {/* Vertical fades: soft at the broth, fullest low down, thinning out as it rises. */}
        <linearGradient id={coreId} gradientUnits="userSpaceOnUse" x1="0" y1={set.baseY} x2="0" y2={set.topY}>
          <stop offset="0" style={{ stopColor: 'var(--color-steam)' }} stopOpacity="0" />
          <stop offset="0.12" style={{ stopColor: 'var(--color-steam)' }} stopOpacity="0.95" />
          <stop offset="0.6" style={{ stopColor: 'var(--color-steam)' }} stopOpacity="0.55" />
          <stop offset="1" style={{ stopColor: 'var(--color-steam)' }} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={underId} gradientUnits="userSpaceOnUse" x1="0" y1={set.baseY} x2="0" y2={set.topY}>
          <stop offset="0" style={{ stopColor: 'var(--color-teal)' }} stopOpacity="0" />
          <stop offset="0.15" style={{ stopColor: 'var(--color-teal)' }} stopOpacity={underOpacity} />
          <stop offset="0.7" style={{ stopColor: 'var(--color-teal)' }} stopOpacity={underOpacity * 0.6} />
          <stop offset="1" style={{ stopColor: 'var(--color-teal)' }} stopOpacity="0" />
        </linearGradient>
      </defs>
      {set.ribbons.map((ribbon, r) => (
        <g key={r} data-steam-ribbon="" data-index={r} data-origin={ribbon.origin}>
          {ribbon.threads.map((thread, i) => (
            <path
              key={`u${i}`}
              data-steam-thread=""
              d={thread.d}
              stroke={`url(#${underId})`}
              strokeWidth={thread.width + 2.4}
            />
          ))}
          {ribbon.threads.map((thread, i) => (
            <path
              key={`c${i}`}
              data-steam-thread=""
              d={thread.d}
              stroke={`url(#${coreId})`}
              strokeOpacity={thread.weight}
              strokeWidth={thread.width}
            />
          ))}
        </g>
      ))}
    </g>
  )
}

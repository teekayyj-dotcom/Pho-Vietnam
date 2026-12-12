import { useId, useRef } from 'react'

import { EASE, gsap, useGSAP } from '@/lib/gsap'
import { MOTION_QUERIES } from '@/lib/motion'
import { cn } from '@/lib/utils'

export interface DewdropProps {
  /** Diameter in px. */
  size?: number
  /** When true the drop condenses in (scale 0 → 1). */
  condensed?: boolean
  /** Change this value to play one ripple ring (e.g. on select). */
  rippleKey?: string | number
  className?: string
}

/**
 * Giọt sương, the map pin: a small glassy drop (radial gradient, highlight crescent, soft shadow) in the
 * identity colours. Condenses with the only allowed overshoot ease (EASE.dewdrop); one ripple ring on
 * select. Reduced motion: appears without animation.
 */
export function Dewdrop({ size = 14, condensed = true, rippleKey, className }: DewdropProps) {
  const rootRef = useRef<SVGSVGElement>(null)
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')

  useGSAP(
    () => {
      const drop = rootRef.current?.querySelector('[data-drop]')
      if (!drop) return
      const mm = gsap.matchMedia()
      mm.add({ motion: MOTION_QUERIES.motion, reduce: MOTION_QUERIES.reduce }, (ctx) => {
        if (ctx.conditions?.reduce) {
          gsap.set(drop, { scale: condensed ? 1 : 0, transformOrigin: '50% 50%' })
          return
        }
        gsap.to(drop, {
          scale: condensed ? 1 : 0,
          duration: condensed ? 0.9 : 0.5,
          ease: condensed ? EASE.dewdrop : 'sine.in',
          transformOrigin: '50% 50%',
        })
      })
    },
    { scope: rootRef, dependencies: [condensed] },
  )

  useGSAP(
    () => {
      if (rippleKey === undefined) return
      const ring = rootRef.current?.querySelector('[data-ring]')
      if (!ring) return
      const mm = gsap.matchMedia()
      mm.add(MOTION_QUERIES.motion, () => {
        gsap.fromTo(
          ring,
          { scale: 1, opacity: 0.7, transformOrigin: '50% 50%' },
          { scale: 2.4, opacity: 0, duration: 1.4, ease: EASE.reveal },
        )
      })
    },
    { scope: rootRef, dependencies: [rippleKey] },
  )

  return (
    <svg
      ref={rootRef}
      width={size}
      height={size}
      viewBox="-12 -12 24 24"
      className={cn('overflow-visible', className)}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={`${uid}-body`} cx="38%" cy="34%" r="70%">
          <stop offset="0" style={{ stopColor: 'var(--color-steam)' }} />
          <stop offset="0.45" style={{ stopColor: 'var(--color-teal-wash)' }} stopOpacity="0.9" />
          <stop offset="1" style={{ stopColor: 'var(--color-teal)' }} stopOpacity="0.92" />
        </radialGradient>
      </defs>
      <circle data-ring="" r="8" fill="none" style={{ stroke: 'var(--color-teal)' }} strokeWidth="0.8" opacity="0" />
      <g data-drop="">
        <ellipse cx="1.2" cy="7.6" rx="6" ry="1.6" style={{ fill: 'var(--color-ink)' }} opacity="0.1" />
        <circle r="7" fill={`url(#${uid}-body)`} />
        <circle r="7" fill="none" style={{ stroke: 'var(--color-teal-deep)' }} strokeOpacity="0.45" strokeWidth="0.6" />
        <path
          d="M-4.6 -1.8 A5 5 0 0 1 -0.8 -5.2"
          fill="none"
          style={{ stroke: 'var(--color-steam)' }}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </g>
    </svg>
  )
}

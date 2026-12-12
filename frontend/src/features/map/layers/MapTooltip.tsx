import type { Ref } from 'react'

import type { MapText } from '../useMapText'

export interface MapTooltipProps {
  ref: Ref<HTMLDivElement>
  /** Province under the pointer or keyboard focus; null hides the tooltip. */
  code: string | null
  text: MapText
}

/**
 * Province name and its dishes. Positioned imperatively by the map (pointer or focused path), so it
 * never re-renders per pointer move. Hidden from assistive tech: the path's aria-label says the same.
 */
export function MapTooltip({ ref, code, text }: MapTooltipProps) {
  return (
    <div
      ref={ref}
      role="presentation"
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 z-(--z-hud) max-w-64 rounded-md border border-ink/10 bg-steam/95 px-3 py-2 text-sm text-ink shadow-[0_8px_24px_rgb(11_53_64/0.06)] transition-opacity duration-200"
      style={{ opacity: code ? 1 : 0 }}
    >
      {code ? (
        <>
          <span className="block font-semibold" lang="vi">
            {text.provinceName(code)}
          </span>
          {text.dishNames(code).map((n) => (
            <span key={n} className="block text-ink-soft" lang="vi">
              {n}
            </span>
          ))}
        </>
      ) : null}
    </div>
  )
}

import type { CSSProperties, KeyboardEvent, PointerEvent, RefObject } from 'react'

import type { MapFrame } from '../layout'

export interface ProvinceHandlers {
  select: (code: string) => void
  keyDown: (e: KeyboardEvent<SVGPathElement>, code: string) => void
  focus: (code: string) => void
  blur: (code: string) => void
  hover: (code: string | null) => void
  pointerMove: (e: PointerEvent<SVGPathElement>) => void
}

export interface ProvinceLayerProps {
  frame: MapFrame
  interactive: boolean
  highlight: ReadonlySet<string>
  active: ReadonlySet<string>
  accents?: Readonly<Record<string, string>>
  hoverCode: string | null
  selectedCode: string | null
  /** The one province with tabIndex 0 (roving tabindex). */
  rovingCode: string
  labelOf: (code: string) => string
  pathRefs: RefObject<Map<string, SVGPathElement>>
  on: ProvinceHandlers
}

/**
 * Land, inside the camera group: coast washes (pigment bleed), the 34 province paths, then the coastline.
 * State is CSS-driven through data attributes; no filters on the province paths (architecture §6.8).
 */
export function ProvinceLayer({
  frame,
  interactive,
  highlight,
  active,
  accents,
  hoverCode,
  selectedCode,
  rovingCode,
  labelOf,
  pathRefs,
  on,
}: ProvinceLayerProps) {
  return (
    <>
      <g aria-hidden="true">
        <path className="coast-wash-wide" d={frame.coastline} />
        <path className="coast-wash" d={frame.coastline} />
      </g>

      <g
        className="provinces"
        onPointerLeave={interactive ? () => on.hover(null) : undefined}
        role={interactive ? undefined : 'presentation'}
      >
        {frame.provinces.map((f) => {
          const code = f.id
          const common = {
            className: 'province',
            d: frame.provincePaths.get(code),
            'data-code': code,
            'data-dish': highlight.has(code) || undefined,
            'data-state': active.has(code) ? 'active' : undefined,
            'data-hover': (interactive && hoverCode === code) || undefined,
            style: accents?.[code] ? ({ '--accent': accents[code] } as CSSProperties) : undefined,
          }
          if (!interactive) return <path key={code} {...common} aria-hidden="true" />
          return (
            <path
              key={code}
              {...common}
              ref={(el) => {
                if (el) pathRefs.current.set(code, el)
                else pathRefs.current.delete(code)
              }}
              data-interactive=""
              role="button"
              tabIndex={code === rovingCode ? 0 : -1}
              aria-label={labelOf(code)}
              aria-pressed={selectedCode === code}
              onClick={() => on.select(code)}
              onKeyDown={(e) => on.keyDown(e, code)}
              onFocus={() => on.focus(code)}
              onBlur={() => on.blur(code)}
              onPointerEnter={(e) => {
                if (e.pointerType !== 'touch') on.hover(code)
              }}
              onPointerMove={(e) => {
                if (e.pointerType !== 'touch') on.pointerMove(e)
              }}
            />
          )
        })}
      </g>

      <g aria-hidden="true">
        <path className="coastline-gold" d={frame.coastline} />
        <path className="coastline" d={frame.coastline} />
      </g>
    </>
  )
}

/** Visible focus ring drawn above everything in the camera group (2px teal-deep + steam halo). */
export function FocusRing({ d }: { d: string | undefined }) {
  if (!d) return null
  return (
    <g aria-hidden="true">
      <path className="focus-ring-halo" d={d} />
      <path className="focus-ring" d={d} />
    </g>
  )
}

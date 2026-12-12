import type { ArchipelagoId } from '../archipelagos'
import type { MapFrame } from '../layout'

export interface ArchipelagoState {
  hover?: true
  active: boolean
}

export interface ArchipelagoLayerProps {
  frame: MapFrame
  interactive: boolean
  stateOf: (id: ArchipelagoId) => ArchipelagoState
  /** Full accessible label, e.g. "Quần đảo Hoàng Sa, thuộc thành phố Đà Nẵng, Việt Nam". */
  a11yLabel: (id: ArchipelagoId) => string
  onSelect?: (code: string) => void
}

/**
 * Hoàng Sa and Trường Sa, inside the camera group. ALWAYS rendered (architecture §6.1):
 * landscape draws the higher-detail islands at their true position over Đà Nẵng / Khánh Hòa;
 * portrait draws them in framed insets in the sea (the Vietnamese national-map convention).
 * Labels are in the screen-space overlay so they keep a constant size.
 */
export function ArchipelagoLayer({ frame, interactive, stateOf, a11yLabel, onSelect }: ArchipelagoLayerProps) {
  return (
    <g className="archipelagos">
      {frame.archipelagos.map((a) => {
        if (!a.d) return null
        const s = stateOf(a.id)
        return (
          <path
            key={a.id}
            className="archipelago"
            d={a.d}
            data-parent={a.parent}
            data-hover={s.hover}
            data-state={s.active ? 'active' : undefined}
            aria-hidden="true"
          />
        )
      })}

      {frame.insets.map((b) => {
        const s = stateOf(b.id)
        const state = { 'data-hover': s.hover, 'data-state': s.active ? 'active' : undefined }
        return (
          <g
            key={b.id}
            className="geo-inset"
            role="img"
            aria-label={a11yLabel(b.id)}
            data-parent={b.parent}
            data-interactive={interactive || undefined}
            onClick={interactive && onSelect ? () => onSelect(b.parent) : undefined}
          >
            <rect className="inset-frame" x={b.x} y={b.y} width={b.w} height={b.h} rx={3} {...state} />
            <path className="archipelago" d={b.d} {...state} />
          </g>
        )
      })}
    </g>
  )
}

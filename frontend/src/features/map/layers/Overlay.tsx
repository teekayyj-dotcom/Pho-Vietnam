import { useLayoutEffect, useRef } from 'react'

import type { ArchipelagoId } from '../archipelagos'
import type { CameraTransform, MapCamera } from '../camera'
import { Dewdrop } from '../Dewdrop'
import type { ArchipelagoMark, MapFrame } from '../layout'
import type { MapPin } from '../types'
import type { ArchipelagoText } from '../useMapText'

export interface OverlayProps {
  frame: MapFrame
  camera: MapCamera
  pins: readonly MapPin[]
  seaLabel: string
  archipelago: (id: ArchipelagoId) => ArchipelagoText
  haloId: string
}

const EDGE = 4

/**
 * Screen-space overlay, outside the camera group: labels, archipelago halos and dewdrop pins keep a
 * constant size at any zoom. Items carry base coordinates in `data-ax` / `data-ay`; a camera subscriber
 * writes their `translate()`. Extra behaviour per item:
 *  - `data-r0`: the halo radius follows the zoom (clamped);
 *  - `data-fit`: the first child is scaled down so the label fits that many base px (portrait insets);
 *  - `data-clamp`: while its anchor is on screen, the label is kept inside the stage edges, so the
 *    archipelago labels are never cut off at narrow widths.
 */
export function Overlay({ frame, camera, pins, seaLabel, archipelago, haloId }: OverlayProps) {
  const ref = useRef<SVGGElement>(null)

  useLayoutEffect(() => {
    const place = (tr: CameraTransform) => {
      const overlay = ref.current
      if (!overlay) return
      for (const el of overlay.querySelectorAll<SVGGElement>('[data-ax]')) {
        let x = Number(el.dataset.ax) * tr.k + tr.x
        const y = Number(el.dataset.ay) * tr.k + tr.y
        const { r0, fit, clamp } = el.dataset
        if (r0) {
          el.firstElementChild?.setAttribute('r', Math.min(Math.max(Number(r0) * tr.k, 12), 110).toFixed(1))
        }
        if (fit) {
          const inner = el.firstElementChild as SVGGraphicsElement | null
          const w = inner?.getBBox().width ?? 0
          const s = w > 0 ? Math.min(1, (Number(fit) * tr.k) / w) : 1
          inner?.setAttribute('transform', `scale(${s.toFixed(3)})`)
        }
        if (clamp !== undefined && x >= 0 && x <= frame.width) {
          const b = el.getBBox()
          if (b.width > 0) {
            const minX = EDGE - b.x
            const maxX = frame.width - EDGE - (b.x + b.width)
            x = Math.min(Math.max(x, minX), Math.max(minX, maxX))
          }
        }
        el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`)
      }
    }
    place(camera.transformOf(camera.state))
    const unsubscribe = camera.subscribe(place)
    // Web fonts change label widths: re-place once they are ready.
    let live = true
    void document.fonts?.ready.then(() => {
      if (live) place(camera.transformOf(camera.state))
    })
    return () => {
      live = false
      unsubscribe()
    }
  })

  return (
    <g ref={ref} className="overlay" pointerEvents="none">
      <g data-ax={frame.seaLabel.x} data-ay={frame.seaLabel.y} aria-hidden="true">
        <text
          className="sea-label"
          textAnchor="middle"
          dominantBaseline="central"
          transform={frame.seaLabel.vertical ? 'rotate(90)' : undefined}
        >
          {seaLabel}
        </text>
      </g>

      {frame.archipelagos.map((a) =>
        a.label.placement === 'inset' ? (
          <InsetLabel key={a.id} mark={a} lines={archipelago(a.id).inset} />
        ) : (
          <g key={a.id}>
            <g
              data-ax={a.center[0]}
              data-ay={a.center[1]}
              data-r0={(a.bounds[1][0] - a.bounds[0][0]) * 0.6}
              aria-hidden="true"
            >
              <circle fill={`url(#${haloId})`} r={14} />
              <circle className="arch-dot" r={2.2} />
            </g>
            <g className="arch-label" data-ax={a.label.x} data-ay={a.label.y} data-clamp="" aria-hidden="true">
              <g transform={a.label.placement === 'below' ? 'translate(0 18)' : 'translate(0 -26)'}>
                <text className="map-label" textAnchor="middle">
                  {archipelago(a.id).name}
                </text>
                <text className="map-label-sub" textAnchor="middle" dy={13}>
                  {archipelago(a.id).parent}
                </text>
              </g>
            </g>
          </g>
        ),
      )}

      {pins.map((p) => {
        const xy = frame.projection(p.anchor)
        if (!xy) return null
        const size = p.active ? 22 : 14
        return (
          <g key={p.id} data-ax={xy[0]} data-ay={xy[1]} aria-hidden="true">
            <g data-pin-id={p.id} data-pin-state={p.active ? 'active' : 'idle'}>
              <g transform={`translate(${-size / 2} ${-size / 2})`}>
                <Dewdrop size={size} rippleKey={p.active ? p.id : undefined} />
              </g>
              {p.active && p.label ? (
                <text className="pin-label" lang="vi" x={13} y={4}>
                  {p.label}
                </text>
              ) : null}
            </g>
          </g>
        )
      })}
    </g>
  )
}

/** Three short lines inside a portrait inset frame, scaled down if the frame is narrower than the text. */
function InsetLabel({ mark, lines }: { mark: ArchipelagoMark; lines: [string, string, string] }) {
  return (
    <g className="arch-label" data-ax={mark.label.x} data-ay={mark.label.y} data-fit={mark.label.fitWidth} aria-hidden="true">
      <g>
        <text className="map-label" textAnchor="middle" y={10}>
          {lines[0]}
        </text>
        <text className="map-label" textAnchor="middle" y={22}>
          {lines[1]}
        </text>
        <text className="map-label-sub" textAnchor="middle" y={34}>
          {lines[2]}
        </text>
      </g>
    </g>
  )
}

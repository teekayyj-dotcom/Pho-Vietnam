import './journey.css'

import { useMemo } from 'react'

import { useMapContext } from '@/features/map'

import { useJourney } from './JourneyContext'
import { basisPath, type Pt, SEA_WAYPOINTS, sCurve, segments } from './trail'

/**
 * The steam trail between consecutive dish anchors (map camera layer, base coordinates). The journey
 * driver draws each segment with DrawSVG from the scroll position and fades the older ones.
 * Same-province hops (Hà Nội, TP.HCM) are tiny wisps; the sea leg sweeps over the East Sea.
 */
export function SteamTrail() {
  const { frame } = useMapContext()
  const { trailRef } = useJourney()

  const paths = useMemo(() => {
    const p = (ll: [number, number]) => (frame.projection(ll) ?? [0, 0]) as Pt
    return segments.map((s) => {
      const a = p(s.from.anchor)
      const b = p(s.to.anchor)
      if (s.viaSea) {
        const via = SEA_WAYPOINTS[frame.layout].map(p)
        return { main: basisPath([a, ...via, b]), strand: basisPath([a, ...via.map(([x, y]): Pt => [x + 6, y + 4]), b]) }
      }
      return { main: basisPath(sCurve(a, b, 0.16)), strand: basisPath(sCurve(a, b, 0.22)) }
    })
  }, [frame])

  return (
    <g ref={trailRef} className="steam-trail" aria-hidden="true" pointerEvents="none">
      {paths.map((d, j) => (
        <g key={segments[j].from.id} data-seg={j} style={{ visibility: 'hidden' }}>
          <path className="trail-shadow" d={d.main} />
          <path className="trail-main" d={d.main} />
          <path className="trail-strand" d={d.strand} />
        </g>
      ))}
    </g>
  )
}

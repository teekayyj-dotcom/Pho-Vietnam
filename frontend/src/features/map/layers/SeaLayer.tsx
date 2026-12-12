import type { MapFrame } from '../layout'

export interface SeaLayerProps {
  frame: MapFrame
  /** Unique gradient ids (one map can appear several times on a page). */
  seaId: string
  haloId: string
}

/**
 * Biển Đông: one large static wash (teal-wash → cream radial gradient), outside the camera group.
 * Also defines the archipelago halo gradient used by the overlay.
 */
export function SeaLayer({ frame, seaId, haloId }: SeaLayerProps) {
  return (
    <>
      <defs>
        <radialGradient id={seaId} cx="70%" cy="56%" r="78%">
          <stop offset="0%" className="sea-stop-a" />
          <stop offset="62%" className="sea-stop-mid" />
          <stop offset="100%" className="sea-stop-b" />
        </radialGradient>
        <radialGradient id={haloId}>
          <stop offset="35%" className="halo-stop-a" />
          <stop offset="100%" className="halo-stop-b" />
        </radialGradient>
      </defs>
      <rect className="sea" width={frame.width} height={frame.height} fill={`url(#${seaId})`} aria-hidden="true" />
    </>
  )
}

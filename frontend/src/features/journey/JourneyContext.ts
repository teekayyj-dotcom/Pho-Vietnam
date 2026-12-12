import { createContext, type RefObject, useContext } from 'react'

export interface JourneyContextValue {
  /** Scroll container holding the sticky stage and the beat elements (`[data-beat]`). */
  containerRef: RefObject<HTMLDivElement | null>
  /** `<g>` holding the steam-trail segments (`[data-seg]`), inside the map's camera group. */
  trailRef: RefObject<SVGGElement | null>
}

export const JourneyContext = createContext<JourneyContextValue | null>(null)

export function useJourney(): JourneyContextValue {
  const ctx = useContext(JourneyContext)
  if (!ctx) throw new Error('useJourney must be used inside the journey section')
  return ctx
}

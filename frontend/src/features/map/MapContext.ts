import { createContext, useContext } from 'react'

import type { MapCamera } from './camera'
import type { GeoData } from './geo'
import type { MapFrame } from './layout'

/** journey: scroll-driven camera · explore: interactive provinces · overview: static whole-country frame. */
export type MapMode = 'journey' | 'explore' | 'overview'

export interface MapContextValue {
  mode: MapMode
  geo: GeoData
  frame: MapFrame
  camera: MapCamera
}

export const MapContext = createContext<MapContextValue | null>(null)

/** Map internals for layers rendered inside `<VietnamMap>` (e.g. the journey driver and steam trail). */
export function useMapContext(): MapContextValue {
  const ctx = useContext(MapContext)
  if (!ctx) throw new Error('useMapContext must be used inside <VietnamMap>')
  return ctx
}

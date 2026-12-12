/**
 * Map of Vietnam (architecture §6). Everything exported here is light: d3-geo, topojson-client and the
 * TopoJSON stay in the lazy `VietnamMapImpl` chunk.
 */
export { ARCHIPELAGO_IDS, ARCHIPELAGO_PARENT, archipelagoOf, type ArchipelagoId } from './archipelagos'
export type { Bounds, Rect } from './bounds'
export { type CameraState, type CameraTransform, type FocusInsets, type FrameOptions, lerpCamera, MapCamera } from './camera'
export { CountryOverviewMap } from './CountryOverviewMap'
export { Dewdrop, type DewdropProps } from './Dewdrop'
export type { GeoData } from './geo'
export type { MapFrame, MapLayout } from './layout'
export { type MapContextValue, type MapMode, useMapContext } from './MapContext'
export type { MapPin, VietnamMapProps } from './types'
export { useMapCamera } from './useMapCamera'
export { useNearViewport } from './useNearViewport'
export { VietnamMap } from './VietnamMap'

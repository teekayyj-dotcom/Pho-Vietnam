import type { ReactNode } from 'react'

import type { LonLat } from '@/content'

import type { FocusInsets } from './camera'
import type { MapMode } from './MapContext'

export interface MapPin {
  id: string
  anchor: LonLat
  /** Visible label (Vietnamese proper noun), shown for the active pin. */
  label?: string
  active?: boolean
}

export interface VietnamMapProps {
  mode?: MapMode
  /** Provinces with a featured dish: permanent soft sand-gold wash. */
  highlightCodes?: readonly string[]
  /** Provinces of the active chapter: stronger wash + accent stroke. */
  activeCodes?: readonly string[]
  /** Accent colour per province code, as a CSS colour (use `var(--color-*)` tokens). */
  accents?: Readonly<Record<string, string>>
  pins?: readonly MapPin[]
  /** Explore mode: currently selected province code. */
  selectedCode?: string | null
  onSelect?: (code: string | null) => void
  /** Part of the stage the camera frames into (e.g. not under a chapter panel). */
  focusInsets?: FocusInsets
  /** Rendered inside the camera group (base coordinates), above provinces: e.g. the steam trail. */
  cameraLayer?: ReactNode
  /** Rendered inside the map context (drivers, HTML overlays, toolbars using `useMapCamera`). */
  children?: ReactNode
  className?: string
}

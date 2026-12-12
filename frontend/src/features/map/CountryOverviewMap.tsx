import { useRef } from 'react'

import { dishes, DISH_PROVINCE_CODES } from '@/content'
import { cn } from '@/lib/utils'

import type { MapPin } from './types'
import { useNearViewport } from './useNearViewport'
import { VietnamMap } from './VietnamMap'

const PINS: MapPin[] = dishes.map((d) => ({ id: d.id, anchor: d.anchor }))

/**
 * Static whole-country frame (Hoàng Sa and Trường Sa included: in place on landscape, in insets on
 * portrait) with the dish provinces washed in, for the outro or the book's map page. Give it a size via
 * `className` (default: 4:5 box, 70svh max). Loads lazily when it approaches the viewport.
 */
export function CountryOverviewMap({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const near = useNearViewport(ref)
  return (
    <div ref={ref} className={cn('relative aspect-[4/5] max-h-[70svh] w-full', className)}>
      {near ? <VietnamMap mode="overview" highlightCodes={DISH_PROVINCE_CODES} pins={PINS} /> : null}
    </div>
  )
}

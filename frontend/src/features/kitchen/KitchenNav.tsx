import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'

import { scrollToTarget } from '@/lib/scroll'
import { cn } from '@/lib/utils'

/*
 * Back / next through the kitchen's five steps by click (client feedback 2026-12-18: "besides scrolling, give a
 * click option, many people are not tech-savvy"). `targets` gives the page y where each panel is fully in view
 * (KitchenSection knows: on the desktop strip it is where the track has moved the panel to the screen's left
 * edge; stacked, the panel's top), and `after` the y past the section. A click goes to the first target beyond
 * the current scroll in that direction, so the controls never need to know which panel is showing.
 */

export interface KitchenNavProps {
  targets: RefObject<() => number[]>
  after: () => number | null
  /** `strip`: inside the desktop strip's frame; `stacked`: stuck to the foot of the screen. */
  variant: 'strip' | 'stacked'
  className?: string
}

const round =
  'pointer-events-auto grid size-11 place-items-center rounded-full border border-gold-pale/35 bg-teal-night/80 text-gold-pale shadow-[0_8px_30px_rgb(4_30_36/0.4)] backdrop-blur-md transition-[background-color,border-color] duration-500 hover:border-gold-pale/65 hover:bg-teal-night focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-pale'

export function KitchenNav({ targets, after, variant, className }: KitchenNavProps) {
  const { t } = useTranslation('kitchen')
  const prevLabel = t('nav.prev')
  const nextLabel = t('nav.next')

  const go = (dir: 1 | -1) => {
    const y = window.scrollY
    const list = targets.current()
    const end = after()
    // A little slack, so a panel just short of its target still counts as the current one.
    const ahead = list.filter((v) => v > y + 8)
    const behind = list.filter((v) => v < y - 8)
    const to = dir > 0 ? (ahead[0] ?? end) : behind[behind.length - 1]
    if (to !== undefined && to !== null) scrollToTarget(to)
  }

  return (
    <nav
      aria-label={t('nav.label')}
      className={cn(
        'pointer-events-none flex items-center gap-2.5',
        variant === 'strip' ? 'absolute right-[clamp(1.25rem,3vw,2.5rem)] bottom-[clamp(1.25rem,4svh,2.25rem)] z-20' : null,
        className,
      )}
    >
      <button type="button" onClick={() => go(-1)} aria-label={prevLabel} title={prevLabel} className={round}>
        <ChevronLeft aria-hidden className={cn('size-5', variant === 'stacked' && 'rotate-90')} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        onClick={() => go(1)}
        className="pointer-events-auto inline-flex h-11 items-center gap-2.5 rounded-full border border-gold-pale/35 bg-teal-night/80 pr-3 pl-5 text-gold-pale shadow-[0_8px_30px_rgb(4_30_36/0.4)] backdrop-blur-md transition-[background-color,border-color] duration-500 hover:border-gold-pale/65 hover:bg-teal-night focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-pale"
      >
        <span className="font-caps text-[0.68rem] leading-none font-medium tracking-[0.24em] whitespace-nowrap uppercase [:root:lang(th)_&]:text-xs [:root:lang(th)_&]:tracking-normal [:root:lang(th)_&]:normal-case">
          {nextLabel}
        </span>
        <ChevronRight aria-hidden className={cn('size-4', variant === 'stacked' && 'rotate-90')} strokeWidth={1.75} />
      </button>
    </nav>
  )
}

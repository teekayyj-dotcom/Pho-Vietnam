import { ChevronDown, ChevronUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { scrollToTarget } from '@/lib/scroll'
import { cn } from '@/lib/utils'

/*
 * Ways on through the map without scrolling (client feedback 2026-12-18: "a banner or bar telling people to keep
 * scrolling or click to explore"; "many people are not tech-savvy, give a click option"; on phones "the scroll
 * gives no control over how fast the dishes go by"). A click scrolls to the previous or next step's resting point
 * (`stepY`), so the scrubbed tour plays as it would under the wheel, one step at a time.
 *
 * - Desktop: a pill at the foot of the map whose words follow the tour (begin on the overview, go on at each dish,
 *   on to the kitchen after the last), with a round "back" button beside it once past the overview.
 * - Phones: the same pill on the overview. At a stop the dish panel is a bottom sheet, so the controls become two
 *   round buttons (back / next) on the right edge, clear of the sheet and the readout.
 */

export interface TourCueProps {
  /** Current tour step (0 = the overview). */
  stepIndex: number
  /** Number of tour steps. */
  steps: number
  /** Page y where step `k` is fully shown; `k === steps` = past the last dish, the way out. */
  stepY: (k: number) => number | null
}

const round =
  'pointer-events-auto grid place-items-center rounded-full border border-gold-pale/30 bg-teal-night/75 text-gold-pale shadow-[0_8px_30px_rgb(4_30_36/0.45)] backdrop-blur-md transition-[background-color,border-color] duration-500 hover:border-gold-pale/60 hover:bg-teal-night/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-pale'

export function TourCue({ stepIndex, steps, stepY }: TourCueProps) {
  const { t } = useTranslation()
  const overview = stepIndex === 0
  const last = stepIndex >= steps - 1
  const label = overview ? t('terrain.cue.start') : last ? t('terrain.cue.end') : t('terrain.cue.next')
  const prevLabel = t('terrain.cue.prev')

  const go = (k: number) => {
    const y = stepY(Math.max(0, k))
    if (y !== null) scrollToTarget(y)
  }
  const next = () => go(stepIndex + 1)
  const prev = () => go(stepIndex - 1)

  return (
    <>
      {/* The pill (desktop always, phones on the overview), with "back" beside it past the overview */}
      <div
        className={cn(
          'pointer-events-none absolute inset-x-0 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] flex items-center justify-center gap-3 md:bottom-8',
          !overview && 'max-md:hidden',
        )}
      >
        {!overview ? (
          <button type="button" onClick={prev} aria-label={prevLabel} title={prevLabel} className={cn(round, 'size-11')}>
            <ChevronUp aria-hidden className="size-4" strokeWidth={1.75} />
          </button>
        ) : null}
        <button
          type="button"
          onClick={next}
          className="group pointer-events-auto inline-flex items-center gap-3 rounded-full border border-gold-pale/30 bg-teal-night/70 py-2.5 pr-3 pl-5 text-gold-pale shadow-[0_8px_30px_rgb(4_30_36/0.45)] backdrop-blur-md transition-[background-color,border-color] duration-500 hover:border-gold-pale/60 hover:bg-teal-night/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-pale"
        >
          <span className="font-caps text-[0.68rem] leading-none font-medium tracking-[0.24em] whitespace-nowrap uppercase md:text-[0.72rem]">
            {label}
          </span>
          <span
            aria-hidden="true"
            className="grid size-7 place-items-center rounded-full bg-gold-pale/15 transition-colors duration-500 group-hover:bg-gold-pale/25"
          >
            <ChevronDown className="size-4 motion-safe:animate-bounce" strokeWidth={1.75} />
          </span>
        </button>
      </div>

      {/* Phones, at a stop: back / next on the right edge */}
      {!overview ? (
        <div className="pointer-events-none absolute top-[42%] right-3 flex -translate-y-1/2 flex-col gap-2.5 md:hidden">
          <button type="button" onClick={prev} aria-label={prevLabel} title={prevLabel} className={cn(round, 'size-11')}>
            <ChevronUp aria-hidden className="size-5" strokeWidth={1.75} />
          </button>
          <button type="button" onClick={next} aria-label={label} title={label} className={cn(round, 'size-11')}>
            <ChevronDown aria-hidden className="size-5 motion-safe:animate-bounce" strokeWidth={1.75} />
          </button>
        </div>
      ) : null}
    </>
  )
}

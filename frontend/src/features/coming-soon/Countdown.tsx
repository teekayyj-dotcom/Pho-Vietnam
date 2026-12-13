import { Fragment, useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import type { Countdown as CountdownValue } from './useCountdown'

type Unit = 'days' | 'hours' | 'minutes' | 'seconds'
const UNITS: readonly Unit[] = ['days', 'hours', 'minutes', 'seconds']
const INTL_UNIT: Record<Unit, string> = { days: 'day', hours: 'hour', minutes: 'minute', seconds: 'second' }

/** "9 days, 3 hours and 12 minutes" in the page language, with correct plurals (Intl, no plural keys). */
function useSpokenRemaining(value: CountdownValue, lang: string): string {
  const { days, hours, minutes } = value
  return useMemo(() => {
    const parts = (
      [
        ['days', days],
        ['hours', hours],
        ['minutes', minutes],
      ] as const
    )
      .filter(([, n], i, all) => n > 0 || (i === all.length - 1 && all.every(([, m]) => m === 0)))
      .map(([unit, n]) =>
        new Intl.NumberFormat(lang, { style: 'unit', unit: INTL_UNIT[unit], unitDisplay: 'long' }).format(n),
      )
    return typeof Intl.ListFormat === 'function'
      ? new Intl.ListFormat(lang, { style: 'long', type: 'conjunction' }).format(parts)
      : parts.join(', ')
  }, [days, hours, minutes, lang])
}

export interface CountdownProps {
  value: CountdownValue
  className?: string
}

/**
 * Days : hours : minutes : seconds, after the layout reference, in the identity type: Montserrat 700 tabular
 * numerals with the gold gradient (§8.2: "large numerals on teal"), caps labels in gold-pale.
 *
 * Accessibility (MDN `timer` role, WebAIM): the ticking digits are hidden from assistive tech; a `timer`
 * (implicitly `aria-live="off"`, so it never chatters) holds one sentence that changes once a minute and is
 * read whole when the visitor reaches it.
 */
export function Countdown({ value, className }: CountdownProps) {
  const { t, i18n } = useTranslation()
  const titleId = useId()
  const lang = i18n.resolvedLanguage ?? 'en'
  const spoken = useSpokenRemaining(value, lang)

  return (
    <div className={className}>
      <h2 id={titleId} className="sr-only">
        {t('comingSoon.countdown.title')}
      </h2>
      <div role="timer" aria-labelledby={titleId} aria-atomic="true">
        <p className="sr-only">{t('comingSoon.countdown.remaining', { time: spoken })}</p>

        <div aria-hidden="true" className="flex items-start justify-center gap-[clamp(0.5rem,2.4vw,1.75rem)]">
          {UNITS.map((unit, i) => {
            const n = value[unit]
            const text = unit === 'days' ? String(n) : String(n).padStart(2, '0')
            return (
              <Fragment key={unit}>
                {i > 0 ? (
                  <span className="cs-digits pt-[0.02em] text-[clamp(1.75rem,min(11vw,8.5svh),5rem)] leading-none text-gold-pale/45">:</span>
                ) : null}
                <div className="flex min-w-[2.2ch] flex-col items-center gap-[clamp(0.3rem,1.2svh,0.85rem)]">
                  <span className="cs-digits block overflow-hidden text-[clamp(1.75rem,min(11vw,8.5svh),5rem)] leading-none">
                    {/* Keyed by value: each change re-mounts the span and replays the soft "tick" (CSS). */}
                    <span key={text} className="cs-digit-tick cs-gold-text inline-block">
                      {text}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'font-caps text-[clamp(0.66rem,0.95vw,0.82rem)] leading-[1.3] font-medium tracking-[0.24em] text-gold-pale uppercase',
                    )}
                  >
                    {t(`comingSoon.countdown.${unit}`)}
                  </span>
                </div>
              </Fragment>
            )
          })}
        </div>
      </div>
    </div>
  )
}

import { useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { isAppLanguage, type AppLanguage } from '@/i18n'
import { cn } from '@/lib/utils'

import { LANGUAGE_OPTIONS } from './languages'
import { useSwitchLanguage } from './useSwitchLanguage'

export type LanguageSwitchTone = 'light' | 'stage'

interface LanguageSwitchProps {
  /** `light` on cream sections, `stage` on the teal stage (follows the header theme). */
  tone?: LanguageSwitchTone
  className?: string
}

/**
 * Header switch EN | TH | VI: a single-select toggle group (radiogroup, roving tabindex, arrow keys).
 * Each option is named in its own language (`lang` + self-name); the visible code is decorative.
 * Switching keeps the same path under the new language and the reader on the same chapter.
 */
export function LanguageSwitch({ tone = 'light', className }: LanguageSwitchProps) {
  const { t, i18n } = useTranslation()
  const switchLanguage = useSwitchLanguage()
  const resolved = i18n.resolvedLanguage
  const current: AppLanguage = isAppLanguage(resolved) ? resolved : 'en'
  const [pending, setPending] = useState<AppLanguage | null>(null)
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  async function select(lng: AppLanguage) {
    if (lng === current || pending) return
    setPending(lng)
    try {
      await switchLanguage(lng)
    } finally {
      setPending(null)
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const index = LANGUAGE_OPTIONS.findIndex((o) => o.lng === current)
    let next = -1
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (index + 1) % LANGUAGE_OPTIONS.length
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp')
      next = (index - 1 + LANGUAGE_OPTIONS.length) % LANGUAGE_OPTIONS.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = LANGUAGE_OPTIONS.length - 1
    if (next < 0) return
    e.preventDefault()
    refs.current[next]?.focus()
    void select(LANGUAGE_OPTIONS[next].lng)
  }

  const stage = tone === 'stage'

  return (
    <div
      role="radiogroup"
      aria-label={t('language.change')}
      aria-busy={pending ? true : undefined}
      onKeyDown={onKeyDown}
      className={cn(
        'inline-flex items-center rounded-full p-0.5 ring-1 transition-[background-color,box-shadow] duration-500 ease-(--ease-silk)',
        stage ? 'bg-steam/5 ring-gold-pale/35' : 'bg-sand-light/60 ring-ink/10',
        className,
      )}
    >
      {LANGUAGE_OPTIONS.map((o, i) => {
        const checked = o.lng === current
        return (
          <button
            key={o.lng}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            lang={o.lng}
            aria-label={t(`language.${o.lng}`, { lng: o.lng })}
            onClick={() => void select(o.lng)}
            className={cn(
              'inline-flex h-8 min-w-10 items-center justify-center rounded-full px-2.5 text-[0.72rem] leading-none font-semibold',
              'transition-[background-color,color] duration-500 ease-(--ease-silk)',
              'focus-visible:outline-2 focus-visible:outline-offset-2',
              stage
                ? 'focus-visible:outline-gold-pale'
                : 'focus-visible:outline-teal-deep',
              checked
                ? stage
                  ? 'bg-gold-pale text-teal-deep'
                  : 'bg-teal text-steam'
                : stage
                  ? 'text-gold-pale hover:bg-steam/10 hover:text-steam'
                  : 'text-ink-soft hover:bg-sand-light hover:text-ink',
              pending === o.lng && 'cursor-wait',
            )}
          >
            {/* Latin abbreviation, identical in every language: tagged `en` so the label keeps its tracking. */}
            <span aria-hidden="true" lang="en" className="tracking-[0.08em]">
              {o.code}
            </span>
          </button>
        )
      })}
    </div>
  )
}

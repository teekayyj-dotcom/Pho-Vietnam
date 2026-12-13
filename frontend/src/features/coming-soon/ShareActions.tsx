import { CalendarPlus, Link2, Share2, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { stripLangTags } from '@/lib/text'
import { cn } from '@/lib/utils'

import { EVENT } from './config'
import { buildIcs, downloadIcs } from './ics'

type Notice = '' | 'copied' | 'copyFailed' | 'calendar'

function canShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function'
}

/** The address to pass on: the site in the visitor's language (the recipient lands in the same language). */
function shareUrl(lang: string): string {
  return `${window.location.origin}/${lang}`
}

function ActionButton({ icon: Icon, label, onClick }: { icon: LucideIcon; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex size-11 items-center justify-center rounded-full text-steam/85 ring-1 ring-steam/20',
        'transition-[color,background-color,box-shadow] duration-300 ease-(--ease-silk)',
        'hover:bg-steam/10 hover:text-steam hover:ring-gold-pale/50',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-pale',
      )}
    >
      <Icon aria-hidden="true" className="size-[1.15rem]" strokeWidth={1.6} />
    </button>
  )
}

/**
 * The layout's social row, as actions that work today: the event has no official social accounts on the
 * site yet (§8.3: client-supplied assets only), so instead of dead links the row offers native share
 * (phones: LINE, Zalo, Messenger… whatever the visitor has), copy link and an all-day calendar entry.
 */
export function ShareActions({ calendar = true, className }: { calendar?: boolean; className?: string }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage ?? 'en'
  const [notice, setNotice] = useState<Notice>('')
  // Client-only app (no SSR), so the feature check can run during render.
  const shareable = canShare()

  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), 3500)
    return () => clearTimeout(id)
  }, [notice])

  const title = stripLangTags(t('brand.logoAlt'))

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl(lang))
      setNotice('copied')
    } catch {
      setNotice('copyFailed')
    }
  }

  async function share() {
    try {
      await navigator.share({ title, text: t('comingSoon.share.text'), url: shareUrl(lang) })
    } catch (err) {
      // The visitor closed the sheet: nothing to do. Anything else: fall back to copying.
      if (!(err instanceof DOMException && err.name === 'AbortError')) await copyLink()
    }
  }

  function addToCalendar() {
    const ics = buildIcs({
      uid: `pho-viet-nam-heritage-journey-2026@${window.location.hostname || 'pho-viet-nam'}`,
      start: EVENT.start,
      end: EVENT.end,
      title,
      description: `${t('comingSoon.calendar.description')}\n${shareUrl(lang)}`,
      location: t('comingSoon.calendar.location'),
      url: shareUrl(lang),
    })
    downloadIcs('pho-viet-nam-heritage-journey.ics', ics)
    setNotice('calendar')
  }

  return (
    <div className={cn('relative flex flex-col items-center', className)}>
      <div className="flex items-center gap-3">
        {shareable ? <ActionButton icon={Share2} label={t('comingSoon.share.share')} onClick={() => void share()} /> : null}
        <ActionButton icon={Link2} label={t('comingSoon.share.copy')} onClick={() => void copyLink()} />
        {calendar ? <ActionButton icon={CalendarPlus} label={t('comingSoon.share.calendar')} onClick={addToCalendar} /> : null}
      </div>
      {/* Floats above the icons, so the one-screen layout never reserves a line for it. */}
      <p
        role="status"
        className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 rounded-full bg-teal-night/90 px-3 py-1 text-[0.8rem] leading-snug whitespace-nowrap text-gold-pale empty:hidden"
      >
        {notice ? t(`comingSoon.share.${notice}`) : ''}
      </p>
    </div>
  )
}

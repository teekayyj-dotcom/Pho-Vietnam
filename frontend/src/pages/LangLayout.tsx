import { useLayoutEffect, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useMatch, useParams } from 'react-router-dom'

import { SiteHeader } from '@/components/layout/SiteHeader'
import { chooseLanguage, getSessionLanguage, isAppLanguage } from '@/i18n'

/** Skip link: move focus to the page's `<main id="main">` (rendered by each page), not just the scroll. */
function onSkipClick(e: MouseEvent<HTMLAnchorElement>) {
  const main = document.getElementById('main')
  if (!main) return
  e.preventDefault()
  if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1')
  main.focus({ preventScroll: true })
  main.scrollIntoView({ block: 'start' })
}

/**
 * `/:lang` shell (architecture §4.1, §5.1). The URL language is the source of truth on a page:
 * i18next and `<html lang>` follow it. An unknown prefix goes back to `/` (gate or stored choice).
 * Landing on `/th` directly without a stored choice counts as choosing Thai (persisted).
 */
export function LangLayout() {
  const { lang } = useParams()
  const { t, i18n } = useTranslation()
  const valid = isAppLanguage(lang)
  // The coming-soon page is a single centred screen with its own language switch: no site header.
  const bare = useMatch('/:lang/coming-soon') !== null

  // Layout effect: `<html lang>` (font variables, Thai rules) is right before the first paint.
  useLayoutEffect(() => {
    if (!isAppLanguage(lang)) return
    document.documentElement.lang = lang
    if (getSessionLanguage() === null) void chooseLanguage(lang)
    else if (i18n.resolvedLanguage !== lang) void i18n.changeLanguage(lang)
  }, [lang, i18n])

  if (!valid) return <Navigate to="/" replace />

  return (
    <>
      <a
        href="#main"
        onClick={onSkipClick}
        className="sr-only rounded-full bg-teal-deep px-5 py-2.5 text-sm font-medium text-steam no-underline focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[calc(var(--z-header)+1)] focus:outline-2 focus:outline-offset-2 focus:outline-gold"
      >
        {t('nav.skipToContent')}
      </a>
      {bare ? null : <SiteHeader lang={lang} />}
      <Outlet />
    </>
  )
}

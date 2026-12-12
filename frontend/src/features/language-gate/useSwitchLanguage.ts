import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { chooseLanguage, SUPPORTED_LANGUAGES, type AppLanguage } from '@/i18n'
import { ScrollTrigger } from '@/lib/gsap'

import { anchorScrollTop, captureScrollAnchor } from './scrollAnchor'

const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))

const LANG_PREFIX = new RegExp(`^/(${SUPPORTED_LANGUAGES.join('|')})(?=/|$)`, 'u')

/** Replace the `/:lang` prefix of a path (`/en/about` → `/th/about`); anything else → `/<lng>`. */
export function withLanguage(pathname: string, lng: AppLanguage): string {
  return LANG_PREFIX.test(pathname) ? pathname.replace(LANG_PREFIX, `/${lng}`) : `/${lng}`
}

/**
 * Switch language from anywhere on the page and stay on the same chapter (architecture §5.1):
 * remember the position → persist + change language → same path under the new language →
 * fonts ready → `ScrollTrigger.refresh()` (text reflow changes section heights) → restore the position.
 */
export function useSwitchLanguage() {
  const navigate = useNavigate()
  const { pathname, search, hash } = useLocation()

  return useCallback(
    async (lng: AppLanguage) => {
      const anchor = captureScrollAnchor()
      await chooseLanguage(lng)
      navigate({ pathname: withLanguage(pathname, lng), search, hash }, { replace: true, preventScrollReset: true })
      await document.fonts.ready
      await nextFrame()
      ScrollTrigger.refresh()
      if (anchor) {
        const y = anchorScrollTop(anchor)
        if (y !== null) window.scrollTo({ top: y, behavior: 'instant' })
      }
    },
    [navigate, pathname, search, hash],
  )
}

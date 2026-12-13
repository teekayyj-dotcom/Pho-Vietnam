import { useLayoutEffect, useRef, useState, type MouseEvent, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'

import { BrandLockup } from '@/components/brand/BrandLockup'
import { LanguageSwitch } from '@/features/language-gate/LanguageSwitch'
import type { AppLanguage } from '@/i18n'
import { cn } from '@/lib/utils'

/**
 * Header theme contract (shared with the page sections):
 *   <section data-header-theme="stage">  teal stage → transparent header, gold logo, steam / gold-pale text
 *   <section data-header-theme="light">  cream page → cream/95 header + 1 px ink/10 hairline, teal logo, ink text
 * The header follows whichever marked element sits under a thin band through its middle. Nested marks:
 * the innermost wins. No mark under the band (or none on the page) → `light`.
 */
export type HeaderTheme = 'light' | 'stage'

const THEME_SELECTOR = '[data-header-theme]'

function themeOf(el: Element): HeaderTheme {
  return el.getAttribute('data-header-theme') === 'stage' ? 'stage' : 'light'
}

/** Last in document order = innermost of nested marks (descendants follow their ancestors). */
function pickInnermost(els: Element[]): Element | null {
  let best: Element | null = null
  for (const el of els) {
    if (!best || best.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) best = el
  }
  return best
}

/** Thin horizontal band (2 px) through the middle of the header, in viewport coordinates. */
function bandOf(header: HTMLElement | null): { top: number; height: number } {
  const h = header?.offsetHeight ?? 72
  return { top: Math.round(h / 2), height: 2 }
}

/** Synchronous read (first paint, before the observer has reported). */
function scanTheme(header: HTMLElement | null): HeaderTheme {
  const { top, height } = bandOf(header)
  const hits = Array.from(document.querySelectorAll(THEME_SELECTOR)).filter((el) => {
    const r = el.getBoundingClientRect()
    return r.top < top + height && r.bottom > top && r.height > 0
  })
  const el = pickInnermost(hits)
  return el ? themeOf(el) : 'light'
}

/**
 * Watches `[data-header-theme]` elements with an IntersectionObserver whose root margin leaves only the
 * header's middle band; a MutationObserver picks up sections that mount later (lazy chunks) or change theme.
 */
function useHeaderTheme(headerRef: RefObject<HTMLElement | null>): HeaderTheme {
  const [theme, setTheme] = useState<HeaderTheme>('light')

  useLayoutEffect(() => {
    const header = headerRef.current
    const intersecting = new Map<Element, boolean>()
    let io: IntersectionObserver | null = null
    let frame = 0

    const compute = () => {
      const hits: Element[] = []
      for (const [el, on] of intersecting) {
        if (!el.isConnected) intersecting.delete(el)
        else if (on) hits.push(el)
      }
      const el = pickInnermost(hits)
      setTheme(el ? themeOf(el) : 'light')
    }

    const build = () => {
      io?.disconnect()
      intersecting.clear()
      const { top, height } = bandOf(header)
      const bottom = Math.max(0, window.innerHeight - top - height)
      io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) intersecting.set(entry.target, entry.isIntersecting)
          compute()
        },
        { rootMargin: `-${top}px 0px -${bottom}px 0px`, threshold: 0 },
      )
      document.querySelectorAll(THEME_SELECTOR).forEach((el) => io?.observe(el))
    }

    const schedule = (fn: () => void) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(fn)
    }

    const mo = new MutationObserver((records) => {
      let rebuild = false
      for (const r of records) {
        if (r.type === 'attributes') {
          rebuild = true
          break
        }
        for (const node of [...r.addedNodes, ...r.removedNodes]) {
          if (node instanceof Element && (node.matches(THEME_SELECTOR) || node.querySelector(THEME_SELECTOR))) {
            rebuild = true
            break
          }
        }
        if (rebuild) break
      }
      if (rebuild) schedule(build)
    })

    const onResize = () => schedule(build)

    setTheme(scanTheme(header))
    build()
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-header-theme'] })
    window.addEventListener('resize', onResize)

    return () => {
      cancelAnimationFrame(frame)
      io?.disconnect()
      mo.disconnect()
      window.removeEventListener('resize', onResize)
    }
  }, [headerRef])

  return theme
}

interface SiteHeaderProps {
  lang: AppLanguage
}

/**
 * Fixed site header: logo (home link) · compact section links · language switch EN | TH | VI.
 * Its colours follow the section beneath it (see the theme contract above).
 */
export function SiteHeader({ lang }: SiteHeaderProps) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const headerRef = useRef<HTMLElement>(null)
  const theme = useHeaderTheme(headerRef)
  const stage = theme === 'stage'
  const home = `/${lang}`

  // Already home: the logo link scrolls back to the top instead of doing nothing.
  function onHomeClick(e: MouseEvent<HTMLAnchorElement>) {
    if (pathname === home || pathname === `${home}/`) {
      e.preventDefault()
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const linkClass = cn(
    'rounded-sm text-sm leading-none font-medium no-underline transition-colors duration-500 ease-(--ease-silk)',
    'focus-visible:outline-2 focus-visible:outline-offset-4',
    stage
      ? 'text-gold-pale hover:text-steam focus-visible:outline-gold-pale'
      : 'text-ink-soft hover:text-ink focus-visible:outline-teal-deep',
  )

  return (
    <header
      ref={headerRef}
      data-theme={theme}
      className={cn(
        'fixed inset-x-0 top-0 z-(--z-header) border-b',
        'transition-[background-color,border-color,color,backdrop-filter] duration-700 ease-(--ease-silk)',
        stage
          ? 'border-transparent bg-transparent text-steam'
          : 'border-ink/10 bg-cream/95 text-ink supports-backdrop-filter:backdrop-blur-sm',
      )}
    >
      <div className="mx-auto flex h-18 max-w-[90rem] items-center justify-between gap-4 px-5 md:h-20 md:px-10">
        <Link
          to={home}
          onClick={onHomeClick}
          className={cn(
            'relative block rounded-sm no-underline focus-visible:outline-2 focus-visible:outline-offset-4',
            stage ? 'focus-visible:outline-gold-pale' : 'focus-visible:outline-teal-deep',
          )}
        >
          {/* Two copies cross-fade with the theme; only the visible one is exposed to assistive tech. */}
          <BrandLockup
            variant="cream"
            size="sm"
            decorative={stage}
            className={cn('transition-opacity duration-700 ease-(--ease-silk)', stage ? 'opacity-0' : 'opacity-100')}
          />
          <BrandLockup
            variant="stage"
            size="sm"
            decorative={!stage}
            className={cn(
              'absolute inset-0 transition-opacity duration-700 ease-(--ease-silk)',
              stage ? 'opacity-100' : 'opacity-0',
            )}
          />
        </Link>

        <div className="flex items-center gap-5 md:gap-8">
          <nav aria-label={t('nav.primary')} className="hidden sm:block">
            {/* TODO(lead): replace with the dish index (sheet on mobile) once features/journey exposes chapters. */}
            <ul className="flex items-center gap-6">
              <li>
                <a href="#journey" className={linkClass}>
                  {t('nav.dishes')}
                </a>
              </li>
              <li>
                <a href="#journey" className={linkClass}>
                  {t('nav.map')}
                </a>
              </li>
            </ul>
          </nav>
          <LanguageSwitch tone={theme} />
        </div>
      </div>
    </header>
  )
}

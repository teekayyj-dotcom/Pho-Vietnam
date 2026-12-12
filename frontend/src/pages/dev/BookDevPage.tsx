import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BookSection } from '@/features/book'
import { ScrollTrigger } from '@/lib/gsap'
import { useSmoothScroll } from '@/lib/scroll'
import { cn } from '@/lib/utils'

/*
 * Dev-only preview of the 3D book (route /dev/book, added by the lead in App.tsx).
 * Tall spacers before and after the section so the scroll timeline can be tried end to end.
 * `?lenis` mounts the shared smooth scroll (lib/scroll) to check the book with and without it.
 * Toolbar labels are English on purpose: this page never ships.
 */

const LANGS = ['en', 'th', 'vi'] as const

/** Mounts the shared Lenis instance for the page's lifetime (only rendered with `?lenis`). */
function SmoothScroll() {
  useSmoothScroll(true)
  return null
}

function Spacer({ label, tone }: { label: string; tone: 'stage' | 'cream' }) {
  return (
    <div
      className={cn(
        'flex h-[120svh] items-center justify-center px-6 text-center',
        tone === 'stage' ? 'stage' : 'bg-sand-light text-ink-soft',
      )}
    >
      <p className="font-caps text-sm font-medium tracking-[0.3em] uppercase">{label}</p>
    </div>
  )
}

export default function BookDevPage() {
  const { i18n } = useTranslation()
  const [lenis] = useState(() => new URLSearchParams(window.location.search).has('lenis'))
  const lang = i18n.resolvedLanguage

  useEffect(() => {
    if (lang) document.documentElement.lang = lang
    const frame = requestAnimationFrame(() => {
      void document.fonts.ready.then(() => ScrollTrigger.refresh())
    })
    return () => cancelAnimationFrame(frame)
  }, [lang])

  return (
    <main id="main" tabIndex={-1} className="outline-none">
      {lenis ? <SmoothScroll /> : null}
      <div className="fixed top-3 right-3 z-[var(--z-header)] flex gap-1 rounded-full bg-cream/90 p-1 text-xs shadow">
        {LANGS.map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => void i18n.changeLanguage(l)}
            className={cn('rounded-full px-3 py-1.5', lang === l ? 'bg-teal text-steam' : 'text-ink')}
          >
            {l}
          </button>
        ))}
        <span className="px-2 py-1.5 text-ink-soft">{lenis ? 'lenis' : 'native'}</span>
      </div>
      <Spacer label="Before the book (hero stand-in)" tone="stage" />
      <BookSection />
      <section id="journey" tabIndex={-1} className="outline-none">
        <Spacer label="After the book (journey stand-in)" tone="cream" />
      </section>
    </main>
  )
}

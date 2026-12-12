import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { BookSection } from '@/features/book'
import { useAppReady } from '@/lib/appReady'
import { ScrollTrigger } from '@/lib/gsap'
import { useSmoothScroll } from '@/lib/scroll'
import {
  BangkokSection,
  BookMapPreview,
  ChefSection,
  HeroSection,
  JourneySection,
  OutroSection,
  SevenFlavoursSection,
} from '@/sections'

/**
 * The landing page, in content-flow order (docs/content-flow.md §1; the optional diaspora interlude is skipped):
 * Hero → Book → Journey (ends in free exploration) → Chef → Seven flavours → Bangkok → Outro.
 * The book ends on its map page (BookMapPreview), and the journey opens on the live map in the same cream.
 */
export function HomePage() {
  const ready = useAppReady()
  const { i18n } = useTranslation()

  // Lenis smooth scroll (no-op under reduced motion), held while the loading screen is on top.
  useSmoothScroll(ready)

  // Recompute trigger positions once fonts are in, after the loader leaves and after a language switch.
  useEffect(() => {
    let alive = true
    const frame = requestAnimationFrame(() => {
      void document.fonts.ready.then(() => {
        if (alive) ScrollTrigger.refresh()
      })
    })
    return () => {
      alive = false
      cancelAnimationFrame(frame)
    }
  }, [ready, i18n.resolvedLanguage])

  return (
    <main id="main" tabIndex={-1} className="outline-none">
      <HeroSection />
      <BookSection mapSlot={<BookMapPreview />} />
      <JourneySection />
      <ChefSection />
      <SevenFlavoursSection />
      <BangkokSection />
      <OutroSection />
    </main>
  )
}

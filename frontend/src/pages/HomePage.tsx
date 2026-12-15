import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { BookSection } from '@/features/book'
import { useAppReady } from '@/lib/appReady'
import { ScrollTrigger } from '@/lib/gsap'
import { useSmoothScroll } from '@/lib/scroll'
import { BookMapPreview, HeroIntroSection, HeroSection, KitchenSection, TerrainSection } from '@/sections'

/**
 * The landing page: Hero (video) → Hero intro (logo, lead, bowl) → Terrain (3D relief-map journey through the
 * dishes, pinned on scroll; id="journey", the header's Dishes / Map target) → Kitchen (the five cooking steps, a
 * pinned horizontal strip on desktop; id="kitchen") → Book.
 * Left out for now (2026-12-15): JourneySection, the 2D map journey the 3D map replaces (the book still ends on its
 * printed map page and dissolves into the cream, with no live map under it), and the Chef, Seven flavours, Bangkok
 * and Outro placeholders.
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
      <HeroIntroSection />
      <TerrainSection />
      <KitchenSection />
      <BookSection mapSlot={<BookMapPreview />} />
    </main>
  )
}

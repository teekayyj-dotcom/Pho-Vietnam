import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { BookSection } from '@/features/book'
import { useAppReady } from '@/lib/appReady'
import { ScrollTrigger } from '@/lib/gsap'
import { useSmoothScroll } from '@/lib/scroll'
import { HeroIntroSection, HeroSection, KitchenSection, TerrainSection } from '@/sections'

/**
 * The landing page: Hero intro (logo, lead, silk ribbons; it opens the page) → Hero (video, which slides up over
 * the hero intro, then shrinks on scroll into the frame of the event intro: kicker, heading, paragraph, link to
 * the journey) → Terrain (3D relief-map journey through the dishes, pinned on scroll, its steam rising over the
 * held event intro; id="journey", the header's Dishes target) → Kitchen (the five cooking steps, a
 * pinned horizontal strip on desktop; id="kitchen") → Book (the printed book opened spread by spread; it ends
 * the page).
 * Left out for now: JourneySection, the 2D map journey the 3D map replaces, and the Chef, Seven flavours,
 * Bangkok and Outro placeholders.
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
      <HeroIntroSection />
      <HeroSection />
      <TerrainSection />
      <KitchenSection />
      <BookSection />
    </main>
  )
}

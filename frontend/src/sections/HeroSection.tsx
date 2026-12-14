import { useTranslation } from 'react-i18next'

import { BunnyBackgroundVideo } from '@/components/media/BunnyBackgroundVideo'
import { VIDEOS } from '@/content/videos'
import { useAppReady } from '@/lib/appReady'

/**
 * Hero: a full-viewport video from Bunny Stream, nothing else on screen.
 * The teal `.stage` gradient shows while the video loads (and if it cannot load).
 * The page title stays in the DOM for screen readers and search engines only.
 * The video starts once the loading screen has finished.
 */
export function HeroSection() {
  const { t } = useTranslation()
  const ready = useAppReady()

  return (
    <section
      id="hero"
      data-header-theme="stage"
      aria-labelledby="hero-title"
      className="stage relative isolate h-svh min-h-[34rem] overflow-hidden"
    >
      <h1 id="hero-title" lang="vi" className="sr-only">
        {t('hero.title')}
      </h1>

      <BunnyBackgroundVideo videoId={VIDEOS.hero} play={ready} className="absolute inset-0" />

      {/* Soft top scrim so the site header stays legible over bright frames */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-teal-night/45 to-transparent"
      />
    </section>
  )
}

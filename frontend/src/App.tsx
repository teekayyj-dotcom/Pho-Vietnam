import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'

import { COMING_SOON_MODE } from '@/features/coming-soon/config'
import { Loader } from '@/features/loader'
import { HomePage } from '@/pages/HomePage'
import { LangLayout } from '@/pages/LangLayout'

/** The gate only shows on a first visit, so it (and the `motion` library behind BlurText) loads on demand. */
const GatePage = lazy(() => import('@/pages/GatePage').then((m) => ({ default: m.GatePage })))

/** Its own chunk: in pre-launch mode it is the only page, so it should not wait for the home page's code. */
const ComingSoonPage = lazy(() => import('@/pages/ComingSoonPage'))

const StyleguidePage = import.meta.env.DEV ? lazy(() => import('@/pages/StyleguidePage')) : null
const MapDevPage = import.meta.env.DEV ? lazy(() => import('@/pages/dev/MapDevPage')) : null
const BookDevPage = import.meta.env.DEV ? lazy(() => import('@/pages/dev/BookDevPage')) : null
const JourneyPanelsDevPage = import.meta.env.DEV ? lazy(() => import('@/pages/dev/JourneyPanelsDevPage')) : null
const TerrainDevPage = import.meta.env.DEV ? lazy(() => import('@/pages/dev/TerrainDevPage')) : null

/** Unknown page under a language → that language's home. */
function LangHomeRedirect() {
  const { lang } = useParams()
  return <Navigate to={`/${lang ?? ''}`} replace />
}

/**
 * Routes (architecture §4.1). The URL language (/en, /th, /vi) is the source of truth on a page.
 * Pre-launch (`VITE_SITE_MODE=coming-soon`): `/` skips the language gate and lands on `/en/coming-soon`
 * (the page has its own language switch); every `/:lang` page lands on `/:lang/coming-soon`.
 * The loading screen sits above every route until fonts and identity assets are ready.
 */
export default function App() {
  return (
    <>
      <Loader />
      <Suspense fallback={<div className="min-h-svh" />}>
        <Routes>
          <Route path="/" element={COMING_SOON_MODE ? <Navigate to="/en/coming-soon" replace /> : <GatePage />} />
          {StyleguidePage ? <Route path="/dev/styleguide" element={<StyleguidePage />} /> : null}
          {MapDevPage ? <Route path="/dev/map" element={<MapDevPage />} /> : null}
          {BookDevPage ? <Route path="/dev/book" element={<BookDevPage />} /> : null}
          {JourneyPanelsDevPage ? <Route path="/dev/journey-panels" element={<JourneyPanelsDevPage />} /> : null}
          {TerrainDevPage ? <Route path="/dev/terrain" element={<TerrainDevPage />} /> : null}
          <Route path=":lang" element={<LangLayout />}>
            <Route index element={COMING_SOON_MODE ? <Navigate to="coming-soon" replace /> : <HomePage />} />
            <Route path="coming-soon" element={<ComingSoonPage />} />
            <Route path="*" element={<LangHomeRedirect />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  )
}

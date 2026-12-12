import { useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import { dishes, dishesByProvince, DISH_PROVINCE_CODES, type Dish, dishNumber, getDish } from '@/content'
import { type FocusInsets, type MapMode, type MapPin, useMapCamera, VietnamMap } from '@/features/map'
import { parseLangRuns } from '@/lib/text'
import { cn } from '@/lib/utils'

/*
 * Dev-only preview of the map module (route /dev/map, added by the lead in App.tsx).
 * Explore mode full screen, the 8 dish provinces washed, dish pins, a side panel for the selected
 * province, and a toolbar to switch mode / language and to test the camera on every dish.
 * Toolbar labels are English on purpose: this page never ships.
 */

const LANGS = ['en', 'th', 'vi'] as const
const WIDE_QUERY = '(min-width: 1024px)'
/** Stable object: a new one would rebuild the camera and reset it to home. */
const PANEL_INSETS: FocusInsets = { right: 400 }

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(query)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

/** Renders `<vi>…</vi>` runs of a locale string with lang="vi". */
function LangRuns({ text }: { text: string }) {
  return (
    <>
      {parseLangRuns(text).map((run, i) =>
        run.lang ? (
          <span key={i} lang={run.lang}>
            {run.text}
          </span>
        ) : (
          run.text
        ),
      )}
    </>
  )
}

const btn =
  'rounded border border-ink/15 bg-steam/90 px-2 py-1 text-xs text-ink hover:bg-sand-light focus-visible:outline-2 focus-visible:outline-teal-deep aria-pressed:border-teal-deep aria-pressed:bg-teal-deep aria-pressed:text-steam'

interface ToolbarProps {
  mode: MapMode
  setMode: (m: MapMode) => void
  activeDishId: string | null
  onDish: (d: Dish | null) => void
}

/** Rendered as a child of <VietnamMap>, so it can use the map camera. */
function DevToolbar({ mode, setMode, activeDishId, onDish }: ToolbarProps) {
  const cam = useMapCamera()
  const { i18n } = useTranslation()
  // Closed by default so it never hides the north of the map; open it to test the camera.
  const [open, setOpen] = useState(false)

  return (
    <details
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="absolute top-3 left-3 z-(--z-hud) max-w-[min(22rem,calc(100vw-1.5rem))] rounded-md border border-ink/10 bg-cream/95 p-2 text-xs text-ink shadow-[0_8px_24px_rgb(11_53_64/0.06)]"
    >
      <summary className="cursor-pointer font-semibold select-none">Map dev · {mode}</summary>
      <div className="mt-2 flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <span className="w-12 text-ink-soft">mode</span>
          {(['explore', 'overview'] as const).map((m) => (
            <button key={m} type="button" className={btn} aria-pressed={mode === m} onClick={() => setMode(m)}>
              {m}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <span className="w-12 text-ink-soft">lang</span>
          {LANGS.map((l) => (
            <button
              key={l}
              type="button"
              className={btn}
              aria-pressed={i18n.resolvedLanguage === l}
              onClick={() => void i18n.changeLanguage(l)}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <span className="w-12 text-ink-soft">camera</span>
          <button
            type="button"
            className={btn}
            onClick={() => {
              onDish(null)
              cam.flyTo(cam.home())
            }}
          >
            home
          </button>
          <button
            type="button"
            className={btn}
            title="Nam Định → Pleiku transit, framed with Hoàng Sa and Trường Sa"
            onClick={() => {
              onDish(null)
              cam.flyTo(cam.frameWithArchipelagos(['37', '79']))
            }}
          >
            37→52 + archipelagos
          </button>
        </div>
        <ol className="flex flex-col gap-1">
          {dishes.map((d) => (
            <li key={d.id}>
              <button
                type="button"
                className={cn(btn, 'w-full text-left')}
                aria-pressed={activeDishId === d.id}
                onClick={() => {
                  onDish(d)
                  cam.flyTo(cam.frameProvinces([d.provinceCode]))
                }}
              >
                <span className="tabular-nums">{dishNumber(d)}</span> frameProvinces(['{d.provinceCode}']) ·{' '}
                <span lang="vi">{d.id}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </details>
  )
}

function ProvincePanel({ code, onClear, wide }: { code: string | null; onClear: () => void; wide: boolean }) {
  const { t } = useTranslation(['map', 'dishes'])
  if (!code && !wide) return null
  const here = code ? (dishesByProvince.get(code) ?? []) : []

  return (
    <aside
      aria-live="polite"
      className={cn(
        'absolute z-(--z-panel) overflow-auto rounded-lg border border-ink/10 bg-sand-light/95 p-5 text-ink shadow-[0_8px_24px_rgb(11_53_64/0.06)]',
        wide ? 'top-4 right-4 max-h-[calc(100%-2rem)] w-[22rem]' : 'inset-x-2 bottom-2 max-h-[42svh]',
      )}
    >
      <p className="font-caps text-[0.72rem] font-medium tracking-[0.3em] text-ink-soft uppercase">
        {t('map:explore.panelTitle')}
      </p>
      {code ? (
        <>
          <div className="mt-2 flex items-start justify-between gap-3">
            <h2 className="font-display text-2xl leading-[1.15] font-bold" lang="vi">
              {t(`map:provinces.${code}` as 'map:provinces.01')}
            </h2>
            <button type="button" className={btn} onClick={onClear}>
              {t('map:explore.clear')}
            </button>
          </div>
          <p className="mt-1 text-xs text-ink-soft">code {code}</p>
          {here.length ? (
            <>
              <h3 className="mt-5 text-sm font-semibold">{t('map:explore.dishesHere')}</h3>
              <ul className="mt-2 flex flex-col gap-4">
                {here.map((d) => (
                  <li key={d.id} className="border-t border-ink/10 pt-3">
                    <p className="text-xs text-gold-deep tabular-nums">No.{dishNumber(d)}</p>
                    <p className="text-lg font-bold" lang="vi">
                      {t(`dishes:${d.id}.name` as 'dishes:pho-ha-noi.name')}
                    </p>
                    <p className="text-sm text-ink-soft">
                      <LangRuns text={t(`dishes:${d.id}.place` as 'dishes:pho-ha-noi.place')} />
                    </p>
                    <p className="mt-1 text-sm leading-[1.65]">
                      <LangRuns text={t(`dishes:${d.id}.summary` as 'dishes:pho-ha-noi.summary')} />
                    </p>
                    {d.heritage === 'national-ich' ? (
                      <p className="mt-1 text-xs font-medium text-teal-deep">{t('map:heritage.nationalIch')}</p>
                    ) : null}
                    <p className="mt-1 text-xs text-ink-soft">{t(`map:elements.${d.element}`)}</p>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-4 text-sm text-ink-soft">{t('map:explore.noDish')}</p>
          )}
        </>
      ) : (
        <p className="mt-3 text-sm text-ink-soft">{t('map:explore.prompt')}</p>
      )}
    </aside>
  )
}

function MapDevPage() {
  const [mode, setMode] = useState<MapMode>('explore')
  const [selected, setSelected] = useState<string | null>(null)
  const [activeDishId, setActiveDishId] = useState<string | null>(null)
  const wide = useMediaQuery(WIDE_QUERY)
  const { t } = useTranslation('dishes')

  const activeDish = activeDishId ? getDish(activeDishId) : undefined
  const pins: MapPin[] = dishes.map((d) => ({
    id: d.id,
    anchor: d.anchor,
    active: d.id === activeDishId,
    label: d.id === activeDishId ? t(`${d.id}.name` as 'pho-ha-noi.name') : undefined,
  }))

  const onDish = (d: Dish | null) => {
    setActiveDishId(d?.id ?? null)
    if (d) setSelected(d.provinceCode)
  }

  return (
    <main className="relative h-svh w-full overflow-hidden bg-cream">
      <h1 className="sr-only">Map dev preview</h1>
      <VietnamMap
        mode={mode}
        highlightCodes={DISH_PROVINCE_CODES}
        activeCodes={activeDish ? [activeDish.provinceCode] : undefined}
        pins={pins}
        selectedCode={selected}
        onSelect={(code) => {
          setSelected(code)
          if (code !== activeDish?.provinceCode) setActiveDishId(null)
        }}
        focusInsets={wide ? PANEL_INSETS : undefined}
      >
        <DevToolbar mode={mode} setMode={setMode} activeDishId={activeDishId} onDish={onDish} />
      </VietnamMap>
      <ProvincePanel
        code={selected}
        wide={wide}
        onClear={() => {
          setSelected(null)
          setActiveDishId(null)
        }}
      />
    </main>
  )
}

export default MapDevPage

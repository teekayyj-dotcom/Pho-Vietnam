import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { type Dish, dishes, dishesByProvince, dishNumber } from '@/content'
import { type MapCamera, useMapCamera } from '@/features/map'
import { prefersReducedMotion } from '@/lib/motion'

import { LangRuns } from './panels/LangRuns'
import { useJourneyStrings } from './strings'

/*
 * Free explore mode, unlocked by the journey's finale on the same map (content-flow §9 folded into §5):
 * clickable provinces with details, the dish list (a click flies the camera to the dish), zoom buttons
 * (the map's ExploreControls). Ported from the first-cut JourneySection.
 */

/**
 * Inside <VietnamMap>: frames `code` (a dish picked from the list), or the whole country when it clears.
 * Mounted only in explore mode. After a camera rebuild (resize, insets) it snaps instead of flying.
 */
export function CameraFollow({ code }: { code: string | null }) {
  const cam = useMapCamera()
  const lastCamera = useRef<MapCamera | null>(null)

  useEffect(() => {
    const rebuilt = lastCamera.current !== cam.camera
    lastCamera.current = cam.camera
    if (!code && rebuilt) return
    const target = code ? cam.frameProvinces([code]) : cam.home()
    if (rebuilt || prefersReducedMotion()) cam.jumpTo(target)
    else cam.flyTo(target)
  }, [cam, code])

  return null
}

const chip =
  'rounded-full border border-ink/15 bg-steam/90 px-3 py-1 text-xs font-medium text-ink transition-colors hover:bg-sand-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-deep'

function ProvinceDetail({ code, onClear }: { code: string; onClear: () => void }) {
  const { t } = useTranslation(['map', 'dishes'])
  const here = dishesByProvince.get(code) ?? []
  return (
    <div className="border-t border-ink/10 pt-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-display text-2xl leading-[1.15] font-bold text-teal-deep" lang="vi">
          {t(`map:provinces.${code}` as 'map:provinces.01')}
        </h3>
        <button type="button" className={chip} onClick={onClear}>
          {t('map:explore.clear')}
        </button>
      </div>
      {here.length ? (
        <ul className="mt-3 flex flex-col gap-3">
          {here.map((d) => (
            <li key={d.id}>
              <p className="text-base font-bold" lang="vi">
                {t(`dishes:${d.id}.name` as 'dishes:pho-ha-noi.name')}
              </p>
              <p className="mt-1 text-sm leading-[1.65]">
                <LangRuns text={t(`dishes:${d.id}.summary` as 'dishes:pho-ha-noi.summary')} />
              </p>
              {d.heritage === 'national-ich' ? (
                <p className="mt-1 text-xs font-medium text-teal-deep">{t('map:heritage.nationalIch')}</p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-ink-soft">{t('map:explore.noDish')}</p>
      )}
    </div>
  )
}

export interface ExplorePanelProps {
  selected: string | null
  activeDishId: string | null
  onPickDish: (dish: Dish) => void
  onClear: () => void
}

/** The explore side panel / sheet content: lead, selected province detail, the 9 dishes north → south. */
export function ExplorePanel({ selected, activeDishId, onPickDish, onClear }: ExplorePanelProps) {
  const { t } = useTranslation(['translation', 'map', 'dishes'])
  const s = useJourneyStrings()

  return (
    <div className="flex flex-col gap-5">
      <header>
        <p aria-hidden="true" className="font-display text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.15] font-bold text-teal-deep">
          {t('sections.journey')}
        </p>
        <p className="mt-2 text-sm leading-[1.6] text-ink">{s('exploreLead')}</p>
        <p className="mt-1 text-sm text-ink-soft">{t('map:explore.prompt')}</p>
      </header>

      <div aria-live="polite">{selected ? <ProvinceDetail code={selected} onClear={onClear} /> : null}</div>

      <ol className="flex flex-col gap-1 border-t border-ink/10 pt-3">
        {dishes.map((d) => (
          <li key={d.id}>
            <button
              type="button"
              aria-pressed={d.id === activeDishId}
              onClick={() => onPickDish(d)}
              className="group flex w-full items-baseline gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-cream/80 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-deep aria-pressed:bg-teal-deep aria-pressed:text-steam"
            >
              <span className="w-6 shrink-0 text-xs text-gold-deep tabular-nums group-aria-pressed:text-gold-pale">
                {dishNumber(d)}
              </span>
              <span className="flex flex-col">
                <span className="font-semibold" lang="vi">
                  {t(`dishes:${d.id}.name` as 'dishes:pho-ha-noi.name')}
                </span>
                <span className="text-xs text-ink-soft group-aria-pressed:text-steam/80">
                  <LangRuns text={t(`dishes:${d.id}.place` as 'dishes:pho-ha-noi.place')} />
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}

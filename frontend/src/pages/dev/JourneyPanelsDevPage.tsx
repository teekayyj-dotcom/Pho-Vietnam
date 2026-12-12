import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { dishes } from '@/content'
import { ChapterPanel, JourneyProgress } from '@/features/journey/panels'

/*
 * Dev-only preview of the journey chapter panels (route /dev/journey-panels, added by the lead in App.tsx).
 * 1. A driver-like stage: the progress controls switch the active chapter, panels cross-fade in place
 *    (desktop side card + a phone-sized frame with the bottom sheet).
 * 2. Every chapter in the side layout, then in the sheet layout.
 * Toolbar labels are English on purpose: this page never ships.
 */

const LANGS = ['en', 'th', 'vi'] as const
const TOTAL = dishes.length

const btn =
  'rounded border border-ink/15 bg-steam px-2.5 py-1 text-xs text-ink hover:bg-sand-light focus-visible:outline-2 focus-visible:outline-teal-deep aria-pressed:border-teal-deep aria-pressed:bg-teal-deep aria-pressed:text-steam'

const h2 = 'mb-4 text-xs font-medium tracking-[0.25em] text-ink-soft uppercase'

/** Faint map-like ground so the cards read as they will over the map. */
const ground = 'bg-sand-light [background-image:radial-gradient(circle_at_30%_40%,var(--color-teal-wash),transparent_60%)]'

export default function JourneyPanelsDevPage() {
  const { i18n } = useTranslation()
  const [active, setActive] = useState(2)
  /** Toggled off then on to replay every enter animation in the galleries. */
  const [shown, setShown] = useState(true)

  const replay = () => {
    setShown(false)
    window.setTimeout(() => setShown(true), 450)
  }

  return (
    <main className="min-h-svh bg-cream px-6 pb-24 text-ink">
      <div className="sticky top-0 z-(--z-hud) -mx-6 mb-8 flex flex-wrap items-center gap-2 border-b border-ink/10 bg-cream/95 px-6 py-3 backdrop-blur">
        <strong className="mr-3 text-sm">Journey panels</strong>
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
        <span className="mx-2 h-4 w-px bg-ink/15" />
        <button type="button" className={btn} onClick={replay}>
          Replay enter
        </button>
        <button type="button" className={btn} onClick={() => setActive((a) => (a + 1) % TOTAL)}>
          Next chapter
        </button>
      </div>

      <section className="mb-16">
        <h2 className={h2}>Stage: active chapter {active + 1}</h2>
        <div className="flex flex-wrap items-start gap-10">
          <div className={`relative flex h-[44rem] w-[48rem] max-w-full items-stretch rounded-xl ${ground}`}>
            <div className="flex items-center pl-6">
              <JourneyProgress variant="rail" active={active} total={TOTAL} onJump={setActive} />
            </div>
            <div className="relative ml-auto h-full w-[26rem] py-6 pr-6">
              <div className="relative h-full">
                {dishes.map((d, i) => (
                  <ChapterPanel
                    key={d.id}
                    dish={d}
                    index={i}
                    total={TOTAL}
                    active={i === active}
                    layout="side"
                    className="absolute inset-x-0 top-0"
                  />
                ))}
              </div>
            </div>
          </div>

          <div className={`relative h-[46rem] w-[390px] overflow-hidden rounded-[2rem] border-8 border-ink ${ground}`}>
            <div className="absolute inset-x-0 top-4 flex justify-center">
              <JourneyProgress variant="compact" active={active} total={TOTAL} onJump={setActive} />
            </div>
            {dishes.map((d, i) => (
              <ChapterPanel
                key={d.id}
                dish={d}
                index={i}
                total={TOTAL}
                active={i === active}
                layout="sheet"
                className="absolute inset-x-0 bottom-0 max-h-[20.7rem]"
              />
            ))}
          </div>
        </div>
      </section>

      <section className="mb-16">
        <h2 className={h2}>Side layout (26rem × 44rem boxes)</h2>
        <div className="flex flex-wrap gap-6">
          {dishes.map((d, i) => (
            <div key={d.id} className={`flex h-[44rem] w-[26rem] items-start rounded-xl p-0 ${ground}`}>
              <ChapterPanel dish={d} index={i} total={TOTAL} active={shown} layout="side" />
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className={h2}>Sheet layout (390 px wide, 45% of an 844 px phone)</h2>
        <div className="flex flex-wrap gap-6">
          {dishes.map((d, i) => (
            <div key={d.id} className={`flex h-[24rem] w-[390px] items-end overflow-hidden rounded-xl ${ground}`}>
              <ChapterPanel
                dish={d}
                index={i}
                total={TOTAL}
                active={shown}
                layout="sheet"
                className="max-h-[23.75rem]"
              />
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}

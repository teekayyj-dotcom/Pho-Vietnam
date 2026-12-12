import { useTranslation } from 'react-i18next'

import { dishes } from '@/content'
import { cn } from '@/lib/utils'

export interface JourneyProgressProps {
  /** 0-based index of the active chapter. */
  active: number
  /** Number of chapters (9). Labels use the dishes in journey order from src/content/dishes.ts. */
  total: number
  /** Called with the 0-based index of the chapter to go to. */
  onJump: (index: number) => void
  /**
   * `auto` (default): the rail from 1024px up, the compact bar below (CSS only, so it never mismatches the viewport).
   * `rail` / `compact`: force one form.
   */
  variant?: 'auto' | 'rail' | 'compact'
  /** Side of the rail where a dot's dish-name label appears on hover / focus. */
  labelSide?: 'left' | 'right'
  className?: string
}

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * Chapter progress for the map journey. Desktop: a vertical rail of numbered dots joined by a hairline
 * that fills in teal as the journey advances. Mobile: a compact "03 / 09" pill whose thin bar is made of
 * one segment button per chapter (24×28px targets). Every control is a button named "03 / 09 · Phở Hà Nội";
 * the active one has aria-current="step".
 */
export function JourneyProgress({
  active,
  total,
  onJump,
  variant = 'auto',
  labelSide = 'right',
  className,
}: JourneyProgressProps) {
  const { t } = useTranslation(['translation', 'dishes'])
  /** −1 before chapter 1 (the journey's intro): nothing is current yet. */
  const current = Math.min(Math.max(active, -1), Math.max(total - 1, 0))

  const nameOf = (i: number) => {
    const d = dishes[i]
    return d ? t(`dishes:${d.id as 'pho-ha-noi'}.name`) : ''
  }
  const labelOf = (i: number) => {
    const name = nameOf(i)
    return name ? `${pad(i + 1)} / ${pad(total)} · ${name}` : `${pad(i + 1)} / ${pad(total)}`
  }
  const fill = current < 0 ? 0 : total > 1 ? (current / (total - 1)) * 100 : 100

  const rail = (
    <nav
      aria-label={t('sections.journey')}
      className={cn(variant === 'auto' && 'hidden lg:block', className)}
    >
      <ol className="relative flex flex-col items-center gap-2">
        <span aria-hidden="true" className="absolute inset-y-4 left-1/2 w-px -translate-x-1/2 bg-ink/15" />
        <span aria-hidden="true" className="absolute inset-y-4 left-1/2 w-px -translate-x-1/2">
          <span
            className="block w-full bg-teal-deep transition-[height] duration-700 ease-(--ease-silk)"
            style={{ height: `${fill}%` }}
          />
        </span>
        {Array.from({ length: total }, (_, i) => {
          const isActive = i === current
          const visited = i < current
          return (
            <li key={i} className="group relative">
              <button
                type="button"
                aria-label={labelOf(i)}
                aria-current={isActive ? 'step' : undefined}
                onClick={() => onJump(i)}
                className="grid size-8 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-deep"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'grid place-items-center rounded-full border text-[0.625rem] leading-none font-semibold tabular-nums transition-all duration-500 ease-(--ease-silk)',
                    isActive
                      ? 'size-8 border-teal-deep bg-teal-deep text-steam shadow-[0_0_0_3px_var(--color-cream),0_0_0_4px_var(--color-gold)]'
                      : visited
                        ? 'size-6 border-teal-deep/60 bg-cream text-teal-deep group-hover:border-teal-deep'
                        : 'size-6 border-ink/20 bg-cream/95 text-ink-soft group-hover:border-ink/50 group-hover:text-ink',
                  )}
                >
                  {pad(i + 1)}
                </span>
              </button>
              <span
                aria-hidden="true"
                lang="vi"
                className={cn(
                  'pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-full bg-ink px-2.5 py-1 text-xs whitespace-nowrap text-steam opacity-0 transition-opacity duration-200 group-focus-within:opacity-100 group-hover:opacity-100',
                  labelSide === 'right' ? 'left-full ml-2' : 'right-full mr-2',
                )}
              >
                {nameOf(i)}
              </span>
            </li>
          )
        })}
      </ol>
    </nav>
  )

  const compact = (
    <nav
      aria-label={t('sections.journey')}
      className={cn(
        'inline-flex items-center gap-3 rounded-full border border-ink/10 bg-cream/95 py-1 pr-2 pl-4 shadow-[0_4px_16px_rgb(11_53_64/0.06)] backdrop-blur-sm',
        variant === 'auto' && 'lg:hidden',
        className,
      )}
    >
      <p aria-hidden="true" className="shrink-0 text-xs leading-none font-medium tracking-[0.08em] tabular-nums">
        <span className="font-bold text-teal-deep">{pad(Math.max(current, 0) + 1)}</span>
        <span className="text-ink-soft"> / {pad(total)}</span>
      </p>
      <ol className="flex items-center">
        {Array.from({ length: total }, (_, i) => (
          <li key={i}>
            <button
              type="button"
              aria-label={labelOf(i)}
              aria-current={i === current ? 'step' : undefined}
              onClick={() => onJump(i)}
              className="group grid h-7 w-6 place-items-center rounded-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-deep"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'block w-[calc(100%-3px)] rounded-full transition-all duration-500 ease-(--ease-silk)',
                  i === current ? 'h-[3px] bg-gold-deep' : i < current ? 'h-0.5 bg-teal-deep' : 'h-0.5 bg-ink/15 group-hover:bg-ink/35',
                )}
              />
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )

  if (variant === 'rail') return rail
  if (variant === 'compact') return compact
  return (
    <>
      {rail}
      {compact}
    </>
  )
}

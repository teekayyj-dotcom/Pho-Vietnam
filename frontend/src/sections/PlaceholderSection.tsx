import { useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import ribbonWave from '@/assets/identity/ribbon-wave.png'
import { EASE, gsap, useGSAP } from '@/lib/gsap'
import { MOTION_QUERIES } from '@/lib/motion'
import { cn } from '@/lib/utils'

/** Section looks from content-flow §1: teal stage, cream page, or the sand backdrop gradient. */
export type SectionLook = 'stage' | 'cream' | 'sand'

export interface PlaceholderSectionProps {
  id: string
  title: string
  look: SectionLook
  /** Make the section a focus target (for "skip to" buttons and in-page links). */
  focusTarget?: boolean
  className?: string
  children?: ReactNode
}

/**
 * A calm stand-in for a section that is not built yet: its title, a hairline and a "coming soon" caps
 * line, in the section's final look. Carries the header theme contract (`data-header-theme`).
 */
export function PlaceholderSection({ id, title, look, focusTarget, className, children }: PlaceholderSectionProps) {
  const { t } = useTranslation()
  const rootRef = useRef<HTMLElement>(null)
  const stage = look === 'stage'

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add(MOTION_QUERIES.motion, () => {
        gsap.from('[data-reveal]', {
          opacity: 0,
          y: 24,
          duration: 1.4,
          ease: EASE.reveal,
          stagger: 0.14,
          scrollTrigger: { id: `${id}-reveal`, trigger: rootRef.current, start: 'top 72%', once: true },
        })
      })
    },
    { scope: rootRef },
  )

  return (
    <section
      ref={rootRef}
      id={id}
      data-header-theme={stage ? 'stage' : 'light'}
      aria-labelledby={`${id}-title`}
      tabIndex={focusTarget ? -1 : undefined}
      className={cn(
        'relative isolate flex min-h-[90svh] items-center justify-center overflow-hidden px-6 py-28 outline-none',
        stage && 'stage',
        look === 'cream' && 'bg-cream text-ink',
        look === 'sand' && 'bg-sand text-ink [background-image:var(--gradient-sand)]',
        className,
      )}
    >
      {stage ? (
        <img
          src={ribbonWave}
          alt=""
          aria-hidden="true"
          width={758}
          height={286}
          loading="lazy"
          decoding="async"
          className="pointer-events-none absolute -bottom-[10%] -left-[10%] -z-10 h-auto w-[120%] max-w-none opacity-30"
        />
      ) : null}

      <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
        <h2
          id={`${id}-title`}
          data-reveal=""
          className={cn(
            'font-display text-[clamp(2.2rem,5.5vw,4.5rem)] leading-[1.15] font-bold text-balance',
            stage ? 'text-gold-pale' : 'text-teal-deep',
          )}
        >
          {title}
        </h2>
        <span
          data-reveal=""
          aria-hidden="true"
          className={cn('mt-7 block h-px w-16', stage ? 'bg-gold/60' : 'bg-teal-deep/30')}
        />
        <p
          data-reveal=""
          className={cn(
            'mt-6 font-caps text-[clamp(0.72rem,0.9vw,0.85rem)] leading-[1.3] font-medium tracking-[0.3em] uppercase',
            stage ? 'text-gold-pale' : 'text-ink-soft',
          )}
        >
          {t('sections.comingSoon')}
        </p>
        {children}
      </div>
    </section>
  )
}

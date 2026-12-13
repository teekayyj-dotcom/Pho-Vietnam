import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import ribbonWave from '@/assets/identity/ribbon-wave.png'
import { BrandLockup } from '@/components/brand/BrandLockup'
import BlurText from '@/components/reactbits/BlurText'
import { chooseLanguage, SUPPORTED_LANGUAGES, suggestLanguage, type AppLanguage } from '@/i18n'
import { useAppReady } from '@/lib/appReady'
import { EASE, gsap, useGSAP } from '@/lib/gsap'
import { MOTION_QUERIES, prefersReducedMotion } from '@/lib/motion'
import { cn } from '@/lib/utils'

import { LANGUAGE_OPTIONS } from './languages'

const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

/**
 * `gate.greeting` is one trilingual line in lockup order ("Hello · สวัสดี · Xin chào"). Split it so each
 * greeting gets its own `lang` (font + voice); if the shape ever changes, fall back to the whole line.
 */
function splitGreeting(line: string): { lng: AppLanguage | null; text: string }[] {
  const parts = line.split('·').map((p) => p.trim()).filter(Boolean)
  if (parts.length !== SUPPORTED_LANGUAGES.length) return [{ lng: null, text: line }]
  return parts.map((text, i) => ({ lng: SUPPORTED_LANGUAGES[i], text }))
}

interface LanguageGateProps {
  /** Called after the choice is persisted and applied; the caller navigates to `/<lng>`. */
  onChosen: (lng: AppLanguage) => void
}

/**
 * First-visit language chooser (architecture §5.1): a full-screen modal dialog on the teal stage.
 * Three options in lockup order, each named in its own language with its own `lang`.
 * `navigator.language` only pre-highlights one (and gives it focus); the visitor still confirms.
 * Arrow keys move between options, Enter/Space choose, Tab stays inside the dialog.
 * The entrance waits for the loading screen (`useAppReady`) and is skipped under reduced motion.
 */
export function LanguageGate({ onChosen }: LanguageGateProps) {
  const { t } = useTranslation()
  const ready = useAppReady()
  const [suggested] = useState(suggestLanguage)
  const [active, setActive] = useState<AppLanguage>(suggested)
  const [pending, setPending] = useState<AppLanguage | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const optionRefs = useRef<Partial<Record<AppLanguage, HTMLButtonElement | null>>>({})
  const titleId = useId()
  const descId = useId()

  const greeting = splitGreeting(t('gate.greeting'))

  // Initial focus on the pre-highlighted option once the gate is visible.
  useEffect(() => {
    if (ready) optionRefs.current[suggested]?.focus({ preventScroll: true })
  }, [ready, suggested])

  // Focus trap, part 2: focus that escapes the dialog (e.g. a click on the page chrome) comes back.
  useEffect(() => {
    if (!ready) return
    const onFocusIn = (e: FocusEvent) => {
      const root = rootRef.current
      if (root && e.target instanceof Node && !root.contains(e.target)) {
        optionRefs.current[active]?.focus({ preventScroll: true })
      }
    }
    document.addEventListener('focusin', onFocusIn)
    return () => document.removeEventListener('focusin', onFocusIn)
  }, [ready, active])

  useGSAP(
    () => {
      if (!ready) return
      const mm = gsap.matchMedia()
      mm.add(MOTION_QUERIES.motion, () => {
        // opacity (not autoAlpha): the options must stay focusable while they fade in.
        gsap.from('[data-gate-reveal]', {
          opacity: 0,
          y: 16,
          duration: 1.4,
          ease: EASE.revealSoft,
          stagger: 0.14,
          delay: 0.1,
        })
        gsap.from('[data-gate-ribbon]', { opacity: 0, x: 40, duration: 2.4, ease: EASE.reveal, delay: 0.3 })
      })
    },
    { scope: rootRef, dependencies: [ready] },
  )

  async function choose(lng: AppLanguage) {
    if (pending) return
    setPending(lng)
    setActive(lng)
    await chooseLanguage(lng)
    const root = rootRef.current
    if (root && !prefersReducedMotion()) {
      await new Promise<void>((resolve) => {
        gsap.to(root, { opacity: 0, duration: 0.5, ease: EASE.reveal, onComplete: resolve })
      })
    }
    onChosen(lng)
  }

  function onDialogKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      // A choice is required: Escape does not dismiss the gate.
      e.preventDefault()
      return
    }
    if (e.key !== 'Tab') return
    const root = rootRef.current
    if (!root) return
    const focusables = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE))
    if (focusables.length === 0) {
      e.preventDefault()
      return
    }
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    if (e.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  function onOptionsKeyDown(e: KeyboardEvent<HTMLUListElement>) {
    const index = LANGUAGE_OPTIONS.findIndex((o) => o.lng === active)
    const n = LANGUAGE_OPTIONS.length
    let next = -1
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (index + 1) % n
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (index - 1 + n) % n
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = n - 1
    if (next < 0) return
    e.preventDefault()
    const lng = LANGUAGE_OPTIONS[next].lng
    setActive(lng)
    optionRefs.current[lng]?.focus()
  }

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      onKeyDown={onDialogKeyDown}
      className="stage fixed inset-0 z-(--z-gate) overflow-x-hidden overflow-y-auto"
    >
      {/* Identity ribbon wave (decorative), drifting in from the right. */}
      <img
        data-gate-ribbon
        src={ribbonWave}
        alt=""
        aria-hidden="true"
        width={758}
        height={286}
        decoding="async"
        draggable={false}
        className={cn(
          'pointer-events-none absolute -right-[8%] bottom-[-2%] w-[min(70vw,47rem)] max-w-none opacity-70 select-none',
          !ready && 'invisible',
        )}
      />

      <div
        className={cn(
          'relative mx-auto flex min-h-full w-full max-w-3xl flex-col items-center justify-center px-6 py-16 text-center sm:py-20',
          !ready && 'invisible',
        )}
      >
        <div data-gate-reveal>
          <BrandLockup variant="stage" size="md" />
        </div>

        {/* Trilingual greeting, each part in its own language, revealed word by word (Thai-safe BlurText). */}
        <div
          id={descId}
          data-gate-reveal
          className="mt-10 flex min-h-[2.75rem] flex-wrap items-baseline justify-center gap-x-4 gap-y-1 text-[clamp(1.5rem,3.4vw,2.25rem)] leading-[1.4] font-medium text-steam sm:mt-12"
        >
          {greeting.map((g, i) => (
            <div key={g.text} lang={g.lng ?? undefined} className="flex items-baseline gap-x-4">
              {i > 0 ? (
                <span aria-hidden="true" className="text-gold">
                  ·
                </span>
              ) : null}
              {ready ? (
                <BlurText text={g.text} trigger="load" animateBy="words" delay={120} blur={8} distance={18} />
              ) : (
                <p>{g.text}</p>
              )}
            </div>
          ))}
        </div>

        {/* Dialog title: "Choose your language" in all three languages. */}
        <h1
          id={titleId}
          data-gate-reveal
          className="mt-5 flex flex-wrap justify-center gap-x-3 gap-y-1 font-caps text-[clamp(0.75rem,1vw,0.9rem)] leading-[1.3] font-medium tracking-[0.28em] text-gold-pale uppercase"
        >
          {SUPPORTED_LANGUAGES.map((lng, i) => (
            <span key={lng} className="inline-flex items-baseline gap-x-3">
              {i > 0 ? (
                <span aria-hidden="true" className="tracking-normal text-gold">
                  ·
                </span>
              ) : null}
              <span lang={lng}>{t('gate.title', { lng })}</span>
            </span>
          ))}
        </h1>

        <ul
          data-gate-reveal
          onKeyDown={onOptionsKeyDown}
          className="mt-10 grid w-full max-w-xl grid-cols-1 gap-3 sm:mt-12 sm:grid-cols-3"
        >
          {LANGUAGE_OPTIONS.map((o) => {
            const highlighted = o.lng === active
            return (
              <li key={o.lng}>
                <button
                  ref={(el) => {
                    optionRefs.current[o.lng] = el
                  }}
                  type="button"
                  lang={o.lng}
                  disabled={pending !== null}
                  aria-busy={pending === o.lng || undefined}
                  onFocus={() => setActive(o.lng)}
                  onClick={() => void choose(o.lng)}
                  className={cn(
                    'flex min-h-14 w-full items-center justify-center rounded-full px-6 py-3 text-lg leading-snug font-medium ring-1',
                    'transition-[background-color,color,box-shadow] duration-500 ease-(--ease-silk)',
                    'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-pale',
                    'disabled:cursor-wait',
                    highlighted
                      ? 'bg-gold text-teal-deep ring-gold'
                      : 'bg-steam/5 text-steam ring-gold-pale/35 hover:bg-steam/10 hover:ring-gold-pale/60',
                    pending !== null && pending !== o.lng && 'opacity-60',
                  )}
                >
                  {t(`language.${o.lng}`, { lng: o.lng })}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

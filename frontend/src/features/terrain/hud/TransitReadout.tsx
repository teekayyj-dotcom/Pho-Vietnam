import { Fragment, type ReactNode, type RefObject, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import type { DishId } from '@/content/dishes'
import { gsap } from '@/lib/gsap'
import { prefersReducedMotion } from '@/lib/motion'
import { cn } from '@/lib/utils'

import { TERRAIN_BEATS, TERRAIN_STOPS, type TerrainStop } from '../contract'
import { bearingDeg, compassWord, DISH_ORIGIN, formatLat, JOURNEY_KM, LEG_KM, type TourStep } from '../tour'

/*
 * Editorial readout: a small monospace route line, the distance (huge, light Montserrat, tabular figures) and a
 * tracked caps caption.
 *
 * The number belongs to the STOP, not the dish: it is the leg the camera just flew (Hà Giang → Hà Nội ≈ 230 km,
 * …), counted over the flight, and it holds while the tour steps through the dishes of the same stop; only the
 * caption changes ("Hà Nội — Phở bò → Phở xào"). At the first stop there is no leg behind us, so instead of
 * "0 km" the readout shows the whole road ahead (the journey total, "depart 01 / n 23.06° → n 10.78°"): the
 * same figure as the overview, now read from the start line.
 */

const pad2 = (n: number) => String(n).padStart(2, '0')
const fmtKm = (v: number) => Math.round(v).toLocaleString('en-US')

/** A caption fragment; Vietnamese fragments are rendered with lang="vi". */
interface Part {
  text: string
  vi?: boolean
}

interface ReadoutText {
  km: number
  route: string
  caption: Part[]
}

type DishName = (id: DishId) => string

/**
 * Dish name as said at its stop: "Phở bò Hà Nội" at Hà Nội reads "Phở bò" (the stop is already in the caption),
 * but a name that would shrink to the bare word ("Phở Sài Gòn" → "Phở") stays whole.
 */
function nameAtStop(full: string, stop: TerrainStop): string {
  if (!full.endsWith(` ${stop.name}`)) return full
  const short = full.slice(0, -(stop.name.length + 1)).trim()
  return short.includes(' ') ? short : full
}

function readoutFor(step: TourStep, dishName: DishName): ReadoutText {
  const first = TERRAIN_STOPS[0]
  const last = TERRAIN_STOPS[TERRAIN_STOPS.length - 1]
  if (!step.stop || !step.beat) {
    return {
      km: JOURNEY_KM,
      route: `journey 01 → ${pad2(TERRAIN_STOPS.length)} / ${formatLat(first.lat)} → ${formatLat(last.lat)}`,
      caption: [
        { text: first.name, vi: true },
        { text: ' → ' },
        { text: last.name, vi: true },
        {
          text: `\n${TERRAIN_STOPS.length} stops · ${TERRAIN_BEATS.length} dishes — heading ${compassWord(bearingDeg(first, last))}`,
        },
      ],
    }
  }

  const { stop, stopIndex: i, beat } = step
  const origin = DISH_ORIGIN[beat.dishId]
  const caption: Part[] = [{ text: stop.name, vi: true }, { text: ' — ' }]
  if (origin) caption.push({ text: nameAtStop(dishName(origin), stop), vi: true }, { text: ' → ' })
  caption.push({ text: nameAtStop(dishName(beat.dishId), stop), vi: true })

  if (i === 0) {
    return {
      km: JOURNEY_KM,
      route: `depart 01 / ${formatLat(stop.lat)} → ${formatLat(last.lat)}`,
      caption,
    }
  }
  const prev = TERRAIN_STOPS[i - 1]
  return {
    km: LEG_KM[i],
    route: `transit ${pad2(i)} → ${pad2(i + 1)} / ${formatLat(prev.lat)} → ${formatLat(stop.lat)} · ${compassWord(bearingDeg(prev, stop))}`,
    caption,
  }
}

/** Fade + rise the element in whenever `key` changes (not on mount). */
function useRiseIn(ref: RefObject<HTMLElement | null>, key: string, delay: number) {
  const first = useRef(true)
  useEffect(() => {
    const el = ref.current
    if (first.current) {
      first.current = false
      return
    }
    if (!el || prefersReducedMotion()) return
    const tween = gsap.fromTo(
      el,
      { autoAlpha: 0, y: 8 },
      { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power1.out', delay },
    )
    return () => {
      tween.kill()
      gsap.set(el, { clearProps: 'opacity,visibility,transform' })
    }
  }, [ref, key, delay])
}

export interface TransitReadoutProps {
  step: TourStep
  /** Seconds the count takes (the camera flight). Only used when the number changes, i.e. a new stop. */
  duration: number
  /** Left-aligned and smaller (the overview, where the centre of the screen is the country itself). */
  compact?: boolean
  /** Text alignment of the stop layout. Default 'right' (the readout sits top-right, clear of the dish panel). */
  align?: 'center' | 'right'
  className?: string
}

export function TransitReadout({ step, duration, compact = false, align = 'right', className }: TransitReadoutProps) {
  // No suspense: the page must not blank while the dishes namespace loads; names fill in once it has.
  const { t } = useTranslation('dishes', { useSuspense: false })
  const dishName: DishName = (id) => t(`${id}.name` as 'pho-ha-noi.name', { defaultValue: '' }) || id
  const { km, route, caption } = readoutFor(step, dishName)
  const captionKey = caption.map((p) => p.text).join('')

  const numberRef = useRef<HTMLSpanElement>(null)
  const routeRef = useRef<HTMLParagraphElement>(null)
  const captionRef = useRef<HTMLParagraphElement>(null)
  const shown = useRef({ v: km })
  const durationRef = useRef(duration)
  // Declared before the count effect, so the count reads this commit's flight time.
  useEffect(() => {
    durationRef.current = duration
  }, [duration])

  // Count to the new leg; runs only when the number changes (a new stop), never between dishes of one stop.
  // Writes the text node directly: no React render per tick.
  useEffect(() => {
    const el = numberRef.current
    if (!el) return
    const counter = shown.current
    const write = () => {
      el.textContent = fmtKm(counter.v)
    }
    write()
    const d = durationRef.current
    if (prefersReducedMotion() || d <= 0) {
      counter.v = km
      write()
      return
    }
    const tween = gsap.to(counter, { v: km, duration: d, ease: 'power2.inOut', onUpdate: write, onComplete: write })
    return () => {
      tween.kill()
    }
  }, [km])

  useRiseIn(routeRef, route, 0.15)
  useRiseIn(captionRef, captionKey, 0.22)

  const alignCls = compact ? 'items-start text-left' : align === 'right' ? 'items-end text-right' : 'items-center text-center'

  return (
    <div
      className={cn('pointer-events-none relative isolate flex flex-col select-none', alignCls, className)}
      style={{ textShadow: '0 0 32px rgb(11 53 64 / 0.75), 0 0 2px rgb(11 53 64 / 0.4)' }}
    >
      {/* Soft ink scrim: keeps the type readable over bright coastline and contours without boxing it in. */}
      <div
        aria-hidden
        className="absolute -inset-x-[14%] -inset-y-[40%] -z-10"
        style={{
          background: compact
            ? 'radial-gradient(closest-side, rgb(11 53 64 / 0.5), rgb(11 53 64 / 0.22) 60%, transparent)'
            : 'radial-gradient(closest-side, rgb(11 53 64 / 0.78), rgb(11 53 64 / 0.5) 55%, rgb(11 53 64 / 0.16) 82%, transparent)',
        }}
      />
      <p ref={routeRef} className="font-mono text-[0.72rem] tracking-[0.04em] text-gold-pale/80 lowercase sm:text-[0.8rem]">
        {route}
      </p>

      <p
        className="mt-[0.12em] flex items-baseline font-sans leading-[0.82] font-extralight text-steam"
        style={{
          fontVariantNumeric: 'tabular-nums lining-nums',
          fontSize: compact ? 'clamp(4.5rem, 9vw, 8.5rem)' : 'clamp(4.5rem, 9vw, 9rem)',
        }}
      >
        {/* Text written by the count effect. */}
        <span ref={numberRef} className="tracking-[-0.055em]" />
        <span className="ml-[0.12em] text-[0.2em] font-light tracking-[0.04em] text-teal-wash/85">km</span>
      </p>

      <p
        ref={captionRef}
        className={cn(
          'mt-[1.1rem] font-caps text-[0.68rem] font-medium tracking-[0.32em] text-steam/90 uppercase sm:text-[0.74rem]',
          compact && 'leading-[2] whitespace-pre-line',
        )}
      >
        {caption.map(
          (p, k): ReactNode =>
            p.vi ? (
              <span key={k} lang="vi">
                {p.text}
              </span>
            ) : (
              <Fragment key={k}>{p.text}</Fragment>
            ),
        )}
      </p>
    </div>
  )
}

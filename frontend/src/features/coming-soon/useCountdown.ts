import { useSyncExternalStore } from 'react'

/**
 * A clock that ticks on whole seconds. One shared timer for every subscriber, aligned to the next
 * second boundary (so the digits never drift or skip), re-synced when the tab becomes visible again
 * (browsers throttle timers in background tabs), and stopped when nobody listens.
 */
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setTimeout> | undefined

const nowSeconds = () => Math.floor(Date.now() / 1000)

function emit() {
  for (const fn of listeners) fn()
}

function schedule() {
  clearTimeout(timer)
  // A few ms past the boundary, so Math.floor lands on the new second.
  timer = setTimeout(
    () => {
      emit()
      schedule()
    },
    1000 - (Date.now() % 1000) + 8,
  )
}

function onVisibility() {
  if (document.hidden) return
  emit()
  schedule()
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  if (listeners.size === 1) {
    schedule()
    document.addEventListener('visibilitychange', onVisibility)
  }
  return () => {
    listeners.delete(fn)
    if (listeners.size === 0) {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }
}

export type EventPhase = 'before' | 'live' | 'after'

export interface Countdown {
  phase: EventPhase
  days: number
  hours: number
  minutes: number
  seconds: number
}

/** Pure: the countdown at `nowMs` for an event running from `startMs` (inclusive) to `endMs` (exclusive). */
export function countdownAt(nowMs: number, startMs: number, endMs: number): Countdown {
  if (nowMs >= endMs) return { phase: 'after', days: 0, hours: 0, minutes: 0, seconds: 0 }
  if (nowMs >= startMs) return { phase: 'live', days: 0, hours: 0, minutes: 0, seconds: 0 }
  // Round up: at 10:00:00.4 with the start at 10:00:05 we show 5 s, and 0 only at the start itself.
  const total = Math.ceil((startMs - nowMs) / 1000)
  return {
    phase: 'before',
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  }
}

/** Live countdown to `startMs`, re-rendering once per second. */
export function useCountdown(startMs: number, endMs: number): Countdown {
  const seconds = useSyncExternalStore(subscribe, nowSeconds, nowSeconds)
  return countdownAt(seconds * 1000, startMs, endMs)
}

import { useSyncExternalStore } from 'react'

/**
 * "App ready" signal: false while the loading screen is on top, true once it has finished its exit.
 * Sections and the language gate wait for it before playing their entrance animations.
 * The loader calls `markAppReady()`; everyone else reads `useAppReady()`.
 */
let ready = false
const listeners = new Set<() => void>()

export function markAppReady(): void {
  if (ready) return
  ready = true
  for (const fn of listeners) fn()
}

export function isAppReady(): boolean {
  return ready
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function useAppReady(): boolean {
  return useSyncExternalStore(subscribe, isAppReady, isAppReady)
}

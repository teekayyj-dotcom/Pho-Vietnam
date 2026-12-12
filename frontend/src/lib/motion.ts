/** Reduced-motion and device-capability helpers (docs/architecture.md §7.4). */

export const MOTION_QUERIES = {
  motion: '(prefers-reduced-motion: no-preference)',
  reduce: '(prefers-reduced-motion: reduce)',
  desktop: '(min-width: 1024px)',
} as const

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(MOTION_QUERIES.reduce).matches
}

/** Low-end heuristic: filtered steam wisps are disabled on these devices. */
export function isLowEndDevice(): boolean {
  return typeof navigator !== 'undefined' && (navigator.hardwareConcurrency ?? 8) <= 4
}

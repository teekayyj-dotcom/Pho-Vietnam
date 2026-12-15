/**
 * Whether a full-screen page (the dish detail overlay) currently covers the home page. Heavy scenes underneath
 * (the 3D terrain) stop drawing while covered: nothing of them is visible, and phones keep their battery.
 */
let covered = false
const listeners = new Set<(covered: boolean) => void>()

export function isPageCovered(): boolean {
  return covered
}

export function setPageCovered(value: boolean): void {
  if (covered === value) return
  covered = value
  listeners.forEach((cb) => cb(value))
}

/** Subscribe to cover changes; returns the unsubscribe function. */
export function onPageCover(cb: (covered: boolean) => void): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

import type { DishId } from '@/content/dishes'
import { type DishPhoto, getDishPhoto } from '@/content/dishPhotos'

/*
 * Small fixed data for the terrain DishPanel. Its UI strings live in the bundled UI namespace (terrain.panel.*).
 */

/** Short dish names for the stop's sub-progress row (Vietnamese names, same in every language). */
export const SHORT_NAME: Partial<Record<DishId, string>> = {
  'pho-ha-noi': 'Phở bò',
  'pho-xao': 'Phở xào',
  'pho-cuon-truc-bach': 'Phở cuốn',
  'pho-ga': 'Phở gà',
  'pho-tai-lan': 'Tái lăn',
}

/**
 * Dishes presented as born from another one: child → parent. Empty since client feedback 2026-12-18: the book does
 * not say Phở xào or Phở cuốn came from Phở bò Hà Nội, so the site does not either.
 */
export const LINEAGE: Partial<Record<DishId, DishId>> = {}

/** Displayed photo width: a 4.5rem thumbnail on phones; on desktop the panel is min(400px, 32vw) minus padding. */
export const DISH_PHOTO_SIZES = '(max-width: 767px) 72px, (max-width: 1250px) 28vw, 352px'

/** Images kept referenced so their decoded bitmaps stay in the browser's image cache. */
const warmed: HTMLImageElement[] = []

/**
 * Fetch and decode dish photos ahead of time, one per idle slot, so arriving at a stop never stalls on a first
 * decode (measured: up to 150 ms on a 4× slowed CPU). Returns a cancel function.
 */
export function warmDishPhotos(ids: readonly DishId[]): () => void {
  let cancelled = false
  const idle = (cb: () => void) => {
    // Safari has no requestIdleCallback.
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(cb, { timeout: 2000 })
    else setTimeout(cb, 200)
  }
  const next = (i: number) => {
    if (cancelled || i >= ids.length) return
    const photo = getDishPhoto(ids[i])
    if (!photo) {
      idle(() => next(i + 1))
      return
    }
    const img = new Image()
    img.decoding = 'async'
    img.sizes = DISH_PHOTO_SIZES
    img.srcset = photo.srcSet
    img.src = photo.src
    warmed.push(img)
    void img
      .decode()
      .catch(() => {})
      .finally(() => idle(() => next(i + 1)))
  }
  idle(() => next(0))
  return () => {
    cancelled = true
  }
}

/** Fetch and decode a photo before the panel swaps to it (never waits longer than `timeoutMs`). */
export function preloadPhoto(photo: DishPhoto | undefined, sizes: string, timeoutMs = 600): Promise<void> {
  if (!photo || typeof Image === 'undefined') return Promise.resolve()
  return new Promise((resolve) => {
    const timer = window.setTimeout(resolve, timeoutMs)
    const done = () => {
      window.clearTimeout(timer)
      resolve()
    }
    const img = new Image()
    img.decoding = 'async'
    img.sizes = sizes
    img.srcset = photo.srcSet
    img.src = photo.src
    img.decode().then(done, done)
  })
}

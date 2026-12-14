import type { DishId } from '@/content/dishes'
import { type DishPhoto } from '@/content/dishPhotos'

/*
 * Small fixed strings for the terrain DishPanel. The prototype keeps them here rather than in the
 * locale files (src/content is owned by the content workstream); move them there if the panel ships.
 */

export type PanelLang = 'en' | 'vi' | 'th'

export function toPanelLang(lng: string | undefined): PanelLang {
  const base = lng?.toLowerCase().split('-')[0]
  return base === 'vi' || base === 'th' ? base : 'en'
}

/** Short dish names for the stop's sub-progress row (Vietnamese names, same in every language). */
export const SHORT_NAME: Partial<Record<DishId, string>> = {
  'pho-ha-noi': 'Phở bò',
  'pho-xao': 'Phở xào',
  'pho-cuon-truc-bach': 'Phở cuốn',
  'pho-ga': 'Phở gà',
  'pho-tai-lan': 'Tái lăn',
}

/** Dishes presented as born from another one (client brief): child → parent. */
export const LINEAGE: Partial<Record<DishId, DishId>> = {
  'pho-xao': 'pho-ha-noi',
  'pho-cuon-truc-bach': 'pho-ha-noi',
}

export const UI: Record<PanelLang, { bornFrom: string; dishesHere: string; stop: string }> = {
  en: { bornFrom: 'Born from', dishesHere: 'Dishes at this stop', stop: 'Stop' },
  vi: { bornFrom: 'Ra đời từ', dishesHere: 'Các món tại điểm dừng này', stop: 'Điểm dừng' },
  th: { bornFrom: 'กำเนิดจาก', dishesHere: 'เมนูที่จุดแวะนี้', stop: 'จุดแวะ' },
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

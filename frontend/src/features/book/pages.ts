/**
 * The printed book's pages (docs/references/Assest/sach pho song ngu.pdf, client update 2026-12-17), cut to the
 * trim box (220 × 200 mm, 1.1 : 1, no bleed or crop marks): pages 2–35 are the inside, as 17 spreads (2 | 3,
 * 4 | 5 … 34 | 35). Page 36 (blank, inside the back cover) is left out. Page 1, the front cover, is instead the
 * right half of page 1 of docs/references/Assest/Bìa Sách Demo (1).pdf (the client's cover, same 1.1 : 1 trim).
 * WebP at 800 and 1600 px wide (1600 × 1455 full size). Static imports resolve to hashed URLs: a file is only
 * fetched when an <img> renders it.
 */
const files = import.meta.glob<string>('../../assets/book/pages/*.webp', { eager: true, import: 'default' })

export interface BookPage {
  /** The printed page number (1 = the front cover). */
  n: number
  src: string
  srcSet: string
}

/** Pixel size of the full-size picture of every page. */
export const PAGE_PX = { w: 1600, h: 1455 } as const

function page(n: number): BookPage {
  const url = (w: number) => {
    const key = `../../assets/book/pages/page-${String(n).padStart(2, '0')}-${w}.webp`
    const found = files[key]
    if (!found) throw new Error(`Missing book page ${key}`)
    return found
  }
  return { n, src: url(1600), srcSet: `${url(800)} 800w, ${url(1600)} 1600w` }
}

export const COVER = page(1)

/** The inside, in reading order: pages 2 to 35. */
export const INSIDE: readonly BookPage[] = Array.from({ length: 34 }, (_, i) => page(i + 2))

/** Spreads of the open book: [left, right]. */
export const SPREADS: readonly (readonly [BookPage, BookPage])[] = Array.from(
  { length: INSIDE.length / 2 },
  (_, i) => [INSIDE[2 * i], INSIDE[2 * i + 1]] as const,
)

/**
 * The leaves that turn, in order. Spread 1's left page is printed on the inside of the front cover; then leaf j
 * carries spread j's right page on its front and spread j + 1's left page on its back; the last spread's right
 * page lies under them all.
 */
export const LEAVES: readonly { front: BookPage; back: BookPage }[] = SPREADS.slice(0, -1).map((spread, j) => ({
  front: spread[1],
  back: SPREADS[j + 1][0],
}))
export const LAST_PAGE = SPREADS[SPREADS.length - 1][1]
export const LEAF_COUNT = LEAVES.length

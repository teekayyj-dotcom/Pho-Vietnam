/**
 * The printed book's pages (docs/references/Assest/sach pho song ngu.pdf, client update 2026-12-17), cut to the
 * trim box (220 × 200 mm, 1.1 : 1, no bleed or crop marks), numbered as in the PDF. Page 36 (blank, inside the
 * back cover) is left out.
 * - The front cover (`cover-*.webp`) is the client's cover instead: the right half of page 1 of
 *   docs/references/Assest/Bìa Sách Demo (1).pdf (same 1.1 : 1 trim).
 * - The PDF's own page 1 (cream, logo and title) follows it as the title page: the first right-hand page, facing
 *   the blank inside of the cover, so that pages 2–35 keep their printed spreads (2 | 3, 4 | 5 … 34 | 35).
 * WebP at 800 and 1600 px wide (1600 × 1455 full size). Static imports resolve to hashed URLs: a file is only
 * fetched when an <img> renders it.
 */
const files = import.meta.glob<string>("../../assets/book/pages/*.webp", {
  eager: true,
  import: "default",
});

export interface BookPage {
  /** The printed page number (1 = the title page, 0 = the front cover). */
  n: number;
  src: string;
  srcSet: string;
}

/** Pixel size of the full-size picture of every page. */
export const PAGE_PX = { w: 1600, h: 1455 } as const;

/** `n` 0 = the front cover. */
function page(n: number): BookPage {
  const name = n === 0 ? "cover" : `page-${String(n).padStart(2, "0")}`;
  const url = (w: number) => {
    const key = `../../assets/book/pages/${name}-${w}.webp`;
    const found = files[key];
    if (!found) throw new Error(`Missing book page ${key}`);
    return found;
  };
  return { n, src: url(1600), srcSet: `${url(800)} 800w, ${url(1600)} 1600w` };
}

export const COVER = page(0);

/** The title page (the PDF's page 1): the first right-hand page, facing the blank inside of the cover. */
export const TITLE_PAGE = page(1);

/** The inside, in reading order: pages 2 to 35. */
export const INSIDE: readonly BookPage[] = Array.from({ length: 34 }, (_, i) =>
  page(i + 2),
);

/** The printed spreads 2 | 3 … 34 | 35. */
const PRINTED: readonly (readonly [BookPage, BookPage])[] = Array.from(
  { length: INSIDE.length / 2 },
  (_, i) => [INSIDE[2 * i], INSIDE[2 * i + 1]] as const,
);

/** Spreads of the open book: [left, right]. Spread 1's left is the blank inside of the cover (null). */
export const SPREADS: readonly (readonly [BookPage | null, BookPage])[] = [
  [null, TITLE_PAGE],
  ...PRINTED,
];

/**
 * The leaves that turn, in order. Spread 1's left page is the inside of the front cover (blank); then leaf j
 * carries spread j's right page on its front and spread j + 1's left page on its back; the last spread's right
 * page lies under them all.
 */
export const LEAVES: readonly { front: BookPage; back: BookPage }[] =
  SPREADS.slice(0, -1).map((spread, j) => ({
    front: spread[1],
    back: PRINTED[j][0], // = SPREADS[j + 1][0], never the blank one
  }));
export const LAST_PAGE = SPREADS[SPREADS.length - 1][1];
export const LEAF_COUNT = LEAVES.length;

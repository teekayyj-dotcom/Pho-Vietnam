import type { DishId } from './dishes'

/*
 * Dish photos for the journey chapters (docs/content-flow.md §2b). Sources: the client's picks in
 * docs/references/Assest/[204] PHỞ VN - Ảnh & Video Web-1/Các loại Phở/ (gà, Sài Gòn, cuốn, Nam Định: DSCF0118,
 * 9998, 0741, 9892), the others from docs/source/Pho_img/ (same shoot, no pick in the folder yet);
 * the served files are WebP exports at 640 / 1024 / 1600 px wide (capped at the source width), metadata
 * stripped, hosted on Cloudflare R2 under `dishes/<dish-id>-<width>.webp` (uploaded with a one-year
 * immutable Cache-Control: give a changed photo a new name rather than overwriting it).
 * A file is only fetched when an <img> renders it.
 * Every dish has a photo; a dish without one would be `undefined` and get the panel's placeholder card.
 */

/** Public base URL of the R2 bucket, no trailing slash. Override with VITE_IMAGE_BASE (e.g. a custom domain). */
const IMAGE_BASE = (import.meta.env.VITE_IMAGE_BASE || 'https://pub-2986acfcb35d4706b5ebf207bb2e20aa.r2.dev').replace(/\/+$/, '')

export interface DishPhoto {
  /** Default candidate (the 1024 file, or the largest one when the source is smaller). */
  src: string
  /** `url 640w, url 1024w, …` for `<img srcSet>`; pair it with a `sizes` attribute. */
  srcSet: string
  /** Intrinsic size of the largest file, for `width`/`height` (aspect ratio, no layout shift). */
  width: number
  height: number
}

/**
 * A photo hosted on R2 as `<stem>-<width>.webp` for each width (ascending). `height` is the largest file's height.
 * The default candidate is the second width (the 1024 file), or the only one.
 */
export function hostedPhoto(stem: string, widths: readonly number[], height: number): DishPhoto {
  const files = widths.map((w) => [`${IMAGE_BASE}/${stem}-${w}.webp`, w] as const)
  const width = widths[widths.length - 1]
  const src = (files[1] ?? files[0])[0]
  return { src, srcSet: files.map(([url, w]) => `${url} ${w}w`).join(', '), width, height }
}

/** `shot`: the DSCF number of the client's pick (2026-12-18 list), when the file is named after it. */
const photo = (id: DishId, widths: readonly number[], height: number, shot?: string) =>
  hostedPhoto(`dishes/${id}${shot ? `-dscf${shot}` : ''}`, widths, height)

const SIZES = [640, 1024, 1600]

export const dishPhotos: Readonly<Record<DishId, DishPhoto | undefined>> = {
  'pho-trang-kim': photo('pho-trang-kim', SIZES, 1066),
  'pho-ha-noi': photo('pho-ha-noi', SIZES, 1059),
  'pho-ga': photo('pho-ga', SIZES, 1067, '0118'),
  'pho-tai-lan': photo('pho-tai-lan', SIZES, 1053),
  'pho-xao': photo('pho-xao', SIZES, 1061),
  'pho-cuon-truc-bach': photo('pho-cuon-truc-bach', SIZES, 1067, '0741'),
  'pho-nam-dinh': photo('pho-nam-dinh', SIZES, 1067, '9892'),
  // Source is 800 px wide: never upscaled.
  'pho-chay-lai-thieu': photo('pho-chay-lai-thieu', [640, 800], 529),
  'pho-sai-gon': photo('pho-sai-gon', SIZES, 1067, '9998'),
}

export function getDishPhoto(id: string): DishPhoto | undefined {
  return (dishPhotos as Record<string, DishPhoto | undefined>)[id]
}

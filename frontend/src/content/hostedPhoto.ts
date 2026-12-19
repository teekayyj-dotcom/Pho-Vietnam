/** R2 hosting of the site's photos: the public base URL and the `<img>` attributes for one exported photo. */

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

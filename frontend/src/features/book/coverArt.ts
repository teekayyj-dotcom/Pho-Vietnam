/**
 * Runtime canvas art for the three.js book: the front cover, the inside of the cover, page tops, page edges and
 * the soft contact shadow. No three.js import here, so this stays a plain module.
 *
 * The front cover is the printed book's own (docs/references/Assest/Bìa Sách Demo (1).pdf, page 1, right
 * half), 1.1 wide for 1 tall like the book's pages. The board overhangs the pages a little, so it is drawn
 * cover-fit, centred (a sliver off each side). The CSS cover (book.css, `.pho-cover`) shows the same file the
 * same way.
 */
import coverFront from '@/assets/book/cover-front.jpg'

export interface CoverImages {
  cover: HTMLImageElement
}

const C = {
  /** The printed cover's teal (sampled from the PDF): boards, inside of the cover. */
  board: '#174a54',
  boardEdge: '#113a43',
  cream: '#fbf5ea',
  sandLight: '#f3e6cf',
} as const

function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.decoding = 'async'
  img.src = src
  return img.decode().then(() => img)
}

let imagesPromise: Promise<CoverImages> | null = null

/** Preload and decode the cover art (once per page). */
export function loadCoverImages(): Promise<CoverImages> {
  imagesPromise ??= loadImage(coverFront).then((cover) => ({ cover }))
  return imagesPromise
}

/** The printed front cover: cover-fit and centred (as `object-fit: cover`), the cover teal behind it. */
export function drawCover(canvas: HTMLCanvasElement, img: CoverImages): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height
  ctx.fillStyle = C.board
  ctx.fillRect(0, 0, w, h)
  const k = Math.max(w / img.cover.naturalWidth, h / img.cover.naturalHeight)
  const iw = img.cover.naturalWidth * k
  const ih = img.cover.naturalHeight * k
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img.cover, (w - iw) / 2, (h - ih) / 2, iw, ih)
}

/** Paper tone with the gutter shade on one side (`spine`: where the binding is). */
function paper(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, spine: 'left' | 'right') {
  ctx.fillStyle = C.cream
  ctx.fillRect(x, y, w, h)
  const g =
    spine === 'left' ? ctx.createLinearGradient(x, 0, x + w * 0.14, 0) : ctx.createLinearGradient(x + w, 0, x + w * 0.86, 0)
  g.addColorStop(0, 'rgba(138, 106, 31, 0.16)')
  g.addColorStop(1, 'rgba(138, 106, 31, 0)')
  ctx.fillStyle = g
  ctx.fillRect(x, y, w, h)
}

/** Inside of the front cover: teal board, cream endpaper flush with the spine (on the right once open). */
export function drawInside(canvas: HTMLCanvasElement, overhangX: number, overhangY: number): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height
  ctx.fillStyle = C.board
  ctx.fillRect(0, 0, w, h)
  paper(ctx, overhangX, overhangY, w - overhangX, h - overhangY * 2, 'right')
}

/** Top page of the block (blank: the DOM page prints its text after the handoff). */
export function drawPageTop(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  paper(ctx, 0, 0, canvas.width, canvas.height, 'left')
}

/** Fore-edge / bottom edge of the page block: fine stripes, as in book.css `.pho-book-block-edge`. */
export function drawPageEdge(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height
  ctx.fillStyle = C.sandLight
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = C.cream
  const step = h / 6 // six fine stripes across the block, as in the CSS edge
  for (let y = 0; y < h; y += step) ctx.fillRect(0, y, w, step / 2)
}

/** Soft contact shadow: same stops as book.css `.pho-book-shadow`. */
export function drawShadow(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const s = canvas.width
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  g.addColorStop(0, 'rgba(11, 53, 64, 0.26)')
  g.addColorStop(0.6, 'rgba(11, 53, 64, 0.12)')
  g.addColorStop(1, 'rgba(11, 53, 64, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, s, s)
}

export const BOOK_COLORS = C

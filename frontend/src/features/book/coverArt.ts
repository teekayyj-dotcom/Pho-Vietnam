/**
 * Runtime canvas art for the three.js book: the front cover (teal stage gradient, gold logo, title, byline,
 * date, the chef's portrait in a thin gold-pale oval), the inside of the cover, page tops, page edges and the
 * soft contact shadow. No three.js import here, so this stays a plain module.
 *
 * The layout numbers in COVER_LAYOUT are shared with the CSS cover (book.css, `.pho-cover`), which is the
 * no-WebGL fallback and the reduced-motion cover, so both read the same.
 */
import chefPhoto from '@/assets/people/chef-quan.jpg'
import logoGold from '@/assets/identity/logo-dark.png'
import ribbonWave from '@/assets/identity/ribbon-wave.png'

export interface CoverText {
  lang: string
  title: string
  byline: string
  place: string
}

export interface CoverImages {
  logo: HTMLImageElement
  ribbon: HTMLImageElement
  chef: HTMLImageElement
}

/** Fractions of the board width (cw) / height (ch). Mirrored in book.css. */
export const COVER_LAYOUT = {
  frameInset: 0.045, // cw
  logoTop: 0.095, // ch: the logo opens the cover (nothing above it)
  logoW: 0.5, // cw (final lockup, 566 × 379: about the former logo's height)
  titleGap: 0.045, // cw below the logo
  titleSize: 0.056, // cw
  ovalCY: 0.665, // ch
  ovalRX: 0.15, // cw
  ovalRY: 0.19, // cw
  photoZoom: 1.35,
  photoOriginY: 0.35, // of the oval box: the face sits in the upper middle of the square photo
  bylineGap: 0.05, // cw below the oval
  bylineSize: 0.04, // cw
  placeY: 0.925, // ch
  placeSize: 0.028, // cw
} as const

const C = {
  tealGlow: '#0e8080',
  tealDeep: '#0d535f',
  tealNight: '#104c59',
  gold: '#ddc681',
  goldPale: '#f1e6c0',
  cream: '#fbf5ea',
  sandLight: '#f3e6cf',
  sand: '#e7c89f',
  steam: '#fffdf8',
  ink: '#0b3540',
} as const

const FONT_STACK = '"Montserrat Variable", "Noto Sans Thai Variable", ui-sans-serif, system-ui, sans-serif'

function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.decoding = 'async'
  img.src = src
  return img.decode().then(() => img)
}

let imagesPromise: Promise<CoverImages> | null = null

/** Preload and decode the logo, the ribbon wave and the chef's portrait (once per page). */
export function loadCoverImages(): Promise<CoverImages> {
  imagesPromise ??= Promise.all([loadImage(logoGold), loadImage(ribbonWave), loadImage(chefPhoto)]).then(
    ([logo, ribbon, chef]) => ({ logo, ribbon, chef }),
  )
  return imagesPromise
}

/**
 * Make sure the Montserrat / Noto Sans Thai faces (and the unicode-range subsets these strings need) are
 * loaded before drawing: `document.fonts.ready` alone does not fetch subsets nobody has used yet.
 */
export async function loadCoverFonts(text: CoverText): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  const sample = `${text.title} ${text.byline} ${text.place}`
  const specs = ['500 32px', '600 32px', '700 32px'].map((w) => `${w} ${FONT_STACK}`)
  await document.fonts.ready
  await Promise.all(specs.map((s) => document.fonts.load(s, sample).catch(() => [])))
}

function caps(text: string, lang: string): string {
  return lang === 'th' ? text : text.toLocaleUpperCase(lang)
}

/** Draw centred text with letter spacing (manual, so it works where `ctx.letterSpacing` does not). */
function drawTracked(ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, tracking: number) {
  if (tracking <= 0) {
    ctx.textAlign = 'center'
    ctx.fillText(text, cx, y)
    return
  }
  const chars = Array.from(text)
  const widths = chars.map((ch) => ctx.measureText(ch).width)
  const total = widths.reduce((sum, w) => sum + w, 0) + tracking * (chars.length - 1)
  let x = cx - total / 2
  ctx.textAlign = 'left'
  chars.forEach((ch, i) => {
    ctx.fillText(ch, x, y)
    x += widths[i] + tracking
  })
}

/** Greedy word wrap (Thai: by Intl.Segmenter words, so marks stay on their consonant). */
function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, lang: string): string[] {
  const words: string[] = []
  if (lang === 'th' && typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    for (const s of new Intl.Segmenter('th', { granularity: 'word' }).segment(text)) words.push(s.segment)
  } else {
    words.push(...text.split(/(\s+)/u))
  }
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    const next = line + w
    if (line && ctx.measureText(next.trim()).width > maxWidth) {
      lines.push(line.trim())
      line = w.trimStart()
    } else line = next
  }
  if (line.trim()) lines.push(line.trim())
  return lines
}

/** The teal stage gradient (architecture §8.2 `--gradient-stage`). */
function stageGradient(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const r = Math.hypot(w, h) * 0.62
  const g = ctx.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.45, r)
  g.addColorStop(0, C.tealGlow)
  g.addColorStop(0.55, C.tealDeep)
  g.addColorStop(1, C.tealNight)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
}

export function drawCover(canvas: HTMLCanvasElement, text: CoverText, img: CoverImages): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height
  const L = COVER_LAYOUT
  const th = text.lang === 'th'
  ctx.clearRect(0, 0, w, h)
  stageGradient(ctx, w, h)

  // Ribbon waves along the bottom, as on the identity poster.
  const rw = w * 1.35
  const rh = (rw * img.ribbon.naturalHeight) / img.ribbon.naturalWidth
  ctx.globalAlpha = 0.3
  ctx.drawImage(img.ribbon, -w * 0.18, h - rh * 0.82, rw, rh)
  ctx.globalAlpha = 1

  // Hairline frame.
  const inset = w * L.frameInset
  ctx.strokeStyle = 'rgba(241, 230, 192, 0.35)'
  ctx.lineWidth = Math.max(1, w * 0.0018)
  ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2)

  ctx.textBaseline = 'middle'

  // Logo.
  const lw = w * L.logoW
  const lh = (lw * img.logo.naturalHeight) / img.logo.naturalWidth
  const logoTop = h * L.logoTop
  ctx.drawImage(img.logo, (w - lw) / 2, logoTop, lw, lh)

  // Title.
  const titleSize = w * L.titleSize
  ctx.font = `700 ${titleSize}px ${FONT_STACK}`
  ctx.fillStyle = C.gold
  ctx.textAlign = 'center'
  const lines = wrapLines(ctx, text.title, w * 0.8, text.lang)
  const lineH = titleSize * (th ? 1.5 : 1.25)
  let ty = logoTop + lh + w * L.titleGap + lineH / 2
  for (const line of lines) {
    ctx.fillText(line, w / 2, ty)
    ty += lineH
  }

  // Portrait in an oval with a thin gold-pale line.
  const cx = w / 2
  const cy = h * L.ovalCY
  const rx = w * L.ovalRX
  const ry = w * L.ovalRY
  const boxX = cx - rx
  const boxY = cy - ry
  const boxW = rx * 2
  const boxH = ry * 2
  ctx.save()
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = C.tealNight
  ctx.fillRect(boxX, boxY, boxW, boxH)
  // object-fit: cover, then scale(photoZoom) around (50%, photoOriginY): same as the CSS cover.
  const k = Math.max(boxW / img.chef.naturalWidth, boxH / img.chef.naturalHeight)
  const iw = img.chef.naturalWidth * k
  const ih = img.chef.naturalHeight * k
  const ox = boxX + boxW * 0.5
  const oy = boxY + boxH * L.photoOriginY
  ctx.translate(ox, oy)
  ctx.scale(L.photoZoom, L.photoZoom)
  ctx.translate(-ox, -oy)
  ctx.drawImage(img.chef, boxX + (boxW - iw) / 2, boxY + (boxH - ih) / 2, iw, ih)
  ctx.restore()
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  ctx.strokeStyle = C.goldPale
  ctx.globalAlpha = 0.85
  ctx.lineWidth = Math.max(1.5, w * 0.003)
  ctx.stroke()
  ctx.globalAlpha = 1

  // Byline.
  const bylineSize = w * L.bylineSize
  ctx.font = `500 ${bylineSize}px ${FONT_STACK}`
  ctx.fillStyle = C.steam
  ctx.textAlign = 'center'
  ctx.fillText(text.byline, cx, cy + ry + w * L.bylineGap + bylineSize / 2)

  // Place and date.
  const placeSize = w * L.placeSize
  ctx.font = `500 ${placeSize}px ${FONT_STACK}`
  ctx.fillStyle = C.goldPale
  drawTracked(ctx, caps(text.place, text.lang), w / 2, h * L.placeY, th ? 0 : placeSize * 0.3)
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
  ctx.fillStyle = C.tealDeep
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

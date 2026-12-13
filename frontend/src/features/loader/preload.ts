/**
 * Real loading work behind the loading screen: identity images (load + decode) and the web fonts.
 * Started once per page load (a module singleton), so a React StrictMode double mount never loads twice
 * and never restarts the clock.
 */
import logoUrl from '@/assets/identity/logo-dark.png'
import ribbonUrl from '@/assets/identity/ribbon-wave.png'
import stageUrl from '@/assets/identity/stage-bg.png'

export { logoUrl, ribbonUrl }

/** Sample covering the Latin and Vietnamese subsets, so both unicode-range faces are fetched. */
const LATIN_VI_SAMPLE = 'PHỞ Việt Nam Hành trình di sản 0123456789%'
const THAI_SAMPLE = 'กำลังโหลด พร้อมแล้ว'

export interface LoadState {
  /** `performance.now()` when loading started: the reference for the minimum display time and the hard cap. */
  readonly startedAt: number
  readonly total: number
  /** Tasks settled so far (resolved or failed: a failure never blocks the site). */
  readonly completed: number
  /** Every task settled. */
  readonly done: Promise<void>
  /** The two images the loader itself shows (logo, ribbon) are decoded, so the entrance can start. */
  readonly visualsReady: Promise<void>
}

let state: LoadState | null = null

function decodeImage(src: string): Promise<void> {
  const img = new Image()
  img.decoding = 'async'
  img.src = src
  // decode() waits for the network load too; it rejects on a broken image, which still counts as settled.
  return img.decode().catch(() => undefined)
}

function loadFont(descriptor: string, sample: string): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return Promise.resolve()
  return document.fonts
    .load(descriptor, sample)
    .then(() => undefined)
    .catch(() => undefined)
}

function fontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return Promise.resolve()
  return document.fonts.ready.then(() => undefined).catch(() => undefined)
}

/** Start (or return the already started) loading work. The Thai face is fetched only for a Thai page. */
export function startLoading(thai: boolean): LoadState {
  if (state) return state

  const logo = decodeImage(logoUrl)
  const ribbon = decodeImage(ribbonUrl)
  const tasks: Promise<void>[] = [
    logo,
    ribbon,
    decodeImage(stageUrl),
    loadFont('500 1em "Montserrat Variable"', LATIN_VI_SAMPLE),
    loadFont('700 1em "Montserrat Variable"', LATIN_VI_SAMPLE),
    loadFont('400 1em "Great Vibes"', LATIN_VI_SAMPLE),
  ]
  if (thai) tasks.push(loadFont('400 1em "Noto Sans Thai Variable"', THAI_SAMPLE))
  // Last, so it also covers the explicit loads above and any face the first render requested.
  tasks.push(fontsReady())

  let completed = 0
  const tracked = tasks.map((p) =>
    p.then(() => {
      completed += 1
    }),
  )
  state = {
    startedAt: performance.now(),
    total: tasks.length,
    get completed() {
      return completed
    },
    done: Promise.all(tracked).then(() => undefined),
    visualsReady: Promise.all([logo, ribbon]).then(() => undefined),
  }
  return state
}

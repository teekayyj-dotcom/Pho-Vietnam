/**
 * Real loading work behind the loading screen: identity images (load + decode), the web fonts, and any
 * task a section registers with `addLoadTask` while the loader is still up (e.g. the hero video).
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
let addTask: ((task: Promise<void>) => void) | null = null
/** Tasks registered before `startLoading` ran; tracked as soon as it does. */
const early: Promise<void>[] = []

/**
 * Let the loading screen wait for `task` too (it still lifts at its hard cap if the task is slow).
 * A failed task counts as settled. Ignored once the loader has finished its work.
 */
export function addLoadTask(task: Promise<void>): void {
  if (addTask) addTask(task)
  else early.push(task)
}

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
  let total = 0
  let settled = false
  let resolveDone!: () => void
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve
  })
  const track = (p: Promise<void>) => {
    total += 1
    void p
      .catch(() => undefined)
      .then(() => {
        completed += 1
        if (completed === total && !settled) {
          settled = true
          resolveDone()
        }
      })
  }
  tasks.forEach(track)
  early.splice(0).forEach(track)
  addTask = (p) => {
    // Once everything has settled the loader is on its way out: a late task no longer holds it.
    if (!settled) track(p)
  }

  state = {
    startedAt: performance.now(),
    get total() {
      return total
    },
    get completed() {
      return completed
    },
    done,
    visualsReady: Promise.all([logo, ribbon]).then(() => undefined),
  }
  return state
}

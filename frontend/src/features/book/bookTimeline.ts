/**
 * The book's scroll timeline as a pure function of progress (0..1) and the measured DOM geometry.
 * Both renderers read the same frame: the DOM book (CSS 3D) and the lazy three.js book. Because the pose
 * is one set of numbers applied with the same transform order in both, the three.js → DOM handoff
 * cannot drift (book-flow-research §3 option C, §4b).
 *
 * Pose = CSS `translate3d(0, y, 0) rotateX(rx) rotateZ(rz) scale3d(s, s, s) translateX(fx)` on the book wrap,
 * whose origin is the spine centre. three.js mirrors it with y flipped (see BookScene).
 */

/** Everything measured from the DOM spread (the source of truth). Lengths in CSS px. */
export interface BookGeometry {
  /** One page (the spread is 2 × pageW). */
  pageW: number
  pageH: number
  /** Page block thickness (the right-hand stack). */
  thickness: number
  /** Cover board thickness. */
  board: number
  /** How far the cover boards overhang the pages (top, bottom, fore-edge). */
  overhang: number
  /** CSS `perspective` of the scene, in px. */
  perspective: number
  /** The sticky stage (= the canvas size). */
  stageW: number
  stageH: number
  /** Offset of the spine centre from the stage centre (normally 0). */
  offsetX: number
  offsetY: number
  /** One page at a time (portrait / narrow screens). */
  narrow: boolean
}

/** One rendered state of the book. */
export interface BookFrame {
  y: number
  rx: number
  rz: number
  s: number
  fx: number
  /** Front cover opening, 0 (closed) → 1 (flat on the left). */
  cover: number
  /** Page turn spread 1 → spread 2, 0 → 1. */
  turn: number
  /** 1 = the three.js book is shown, 0 = the DOM book. */
  skin: number
  /** Printed text on the DOM pages, 0 → 1. */
  text: number
  /** Pages lifting a few degrees from the spine (DOM only, after the handoff), 0 → 1. */
  lift: number
  /** UI opacities. */
  hint: number
  openUi: number
}

/** The handoff pose (the CodePen tilt): where the three.js book ends and the DOM spread begins. */
export const HANDOFF = { rx: 27, rz: -10 } as const

/** Start pose (the closed book lying on the page) and the "turned toward the viewer" pose. */
const START = { rx: 50, rz: -22, s: 0.86, y: 0.05 } as const
const FACING = { rx: 15, rz: -5, s: 1, y: 0 } as const

/**
 * Scroll length of the timeline in svh (the section is this + 100svh tall: the sticky stage scrolls through
 * it from `top top` to `bottom bottom`). The marks below are fractions of it; at 560svh, 0.01 ≈ 5.6svh.
 * The book ends the page: it closes on spread 2, held flat and framed whole, and the page ends there.
 */
export const SCROLL_SVH = 560
export const TOTAL_SVH = SCROLL_SVH

/**
 * Kept for JourneySection (the 2D map journey, not on the page for now), which was pulled up under the end of
 * the book. The book no longer hands over to a map.
 */
export const EXIT_SVH = 60

/** Progress marks of the pinned timeline (used by the buttons). */
export const MARKS = {
  /** 0 → turnToViewer: the closed book turns toward the viewer. */
  turnToViewer: [0, 0.15],
  /** The cover swings open around the spine (three.js), while the book settles into the handoff pose. */
  coverOpen: [0.15, 0.3625],
  pose: [0.13, 0.3625],
  /** Crossfade canvas → DOM spread. */
  handoff: [0.366, 0.4125],
  /** The pages print in (the pictures fade up from the paper), pages lift from the spine. */
  textIn: [0.4125, 0.47],
  /** Page turn spread 1 → spread 2. */
  pageTurn: [0.5375, 0.675],
  /** Narrow only: the view follows the turning page to the left page. */
  panLeft: [0.575, 0.675],
  /**
   * The book flattens and the camera frames spread 2 whole (on every screen: its picture runs across the
   * gutter), straight on; then it holds there to the end.
   */
  spreadZoom: [0.694, 0.82],
  spreadHold: [0.82, 1],
} as const

/** Where "Open the book" scrolls to: spread 1 fully printed. */
export const OPEN_PROGRESS = 0.5

/* ---------------------------------------------------------------- easing (pure, no GSAP needed) */

type Ease = (t: number) => number
const linear: Ease = (t) => t
const sineInOut: Ease = (t) => -(Math.cos(Math.PI * t) - 1) / 2
const sineOut: Ease = (t) => Math.sin((t * Math.PI) / 2)
const power1InOut: Ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
const power2InOut: Ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/** Eased local progress of `p` inside [a, b], clamped to 0..1. */
function seg(p: number, [a, b]: readonly [number, number], ease: Ease = linear): number {
  if (p <= a) return 0
  if (p >= b) return 1
  return ease((p - a) / (b - a))
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Height of the cover hinge above the table: it drops from the top of the block to the table as it opens. */
export function hingeZ(cover: number, thickness: number): number {
  return thickness * (1 - cover)
}

/** Scale that makes the flat page block (top `thickness` above the table) appear `m` times its size. */
function depthScale(m: number, g: BookGeometry): number {
  return (m * g.perspective) / (g.perspective + m * g.thickness)
}

/** Share of the stage the spread 2 framing may use: a little side margin, and room above for the site header. */
const SPREAD_FRAME = { w: 0.92, h: 0.8 } as const

/** The flat framing of spread 2: the whole spread, boards included, centred on the spine. */
export function spreadFraming(g: BookGeometry): { s: number; fx: number } {
  const boardW = g.pageW + g.overhang
  const boardH = g.pageH + g.overhang * 2
  const m = Math.min((g.stageW * SPREAD_FRAME.w) / (boardW * 2), (g.stageH * SPREAD_FRAME.h) / boardH)
  return { s: depthScale(m, g), fx: 0 }
}

export function computeFrame(p: number, g: BookGeometry): BookFrame {
  const a = seg(p, MARKS.turnToViewer, sineInOut)
  const o = seg(p, MARKS.pose, sineInOut)
  const b = seg(p, MARKS.spreadZoom, power2InOut)

  // Horizontal framing: the closed book is centred on itself; the open book on the spine (wide) or on the
  // page in focus (narrow: one page at a time), and spread 2 on the spine.
  const closedFx = -(g.pageW + g.overhang) / 2
  const focusFx = g.narrow ? -g.pageW / 2 + g.pageW * seg(p, MARKS.panLeft, sineInOut) : 0
  const spread = spreadFraming(g)

  // Tilted pose → flat, framed on spread 2.
  return {
    y: lerp(lerp(lerp(START.y, FACING.y, a), -0.015, o), 0, b) * g.stageH,
    rx: lerp(lerp(lerp(START.rx, FACING.rx, a), HANDOFF.rx, o), 0, b),
    rz: lerp(lerp(lerp(START.rz, FACING.rz, a), HANDOFF.rz, o), 0, b),
    s: lerp(lerp(START.s, FACING.s, a), spread.s, b),
    fx: lerp(lerp(closedFx, focusFx, o), spread.fx, b),
    cover: seg(p, MARKS.coverOpen, power1InOut),
    turn: seg(p, MARKS.pageTurn, power1InOut),
    skin: 1 - seg(p, MARKS.handoff),
    text: seg(p, MARKS.textIn, sineOut),
    // Pages lift from the spine after the handoff, and lie flat again as the camera frames spread 2.
    lift: seg(p, [0.4125, 0.4625], sineInOut) * (1 - seg(p, [0.694, 0.7625], sineInOut)),
    hint: 1 - seg(p, [0.01, 0.056]),
    openUi: 1 - seg(p, [0.1125, 0.175]),
  }
}

/** The CSS transform of the book wrap for a frame (three.js applies the same numbers). */
export function wrapTransform(f: BookFrame): string {
  // scale3d, not scale(): the depth of the page block scales with the book, as in three.js (setScalar),
  // which spreadFraming's perspective correction assumes.
  const s = f.s.toFixed(4)
  return (
    `translate3d(0px, ${f.y.toFixed(2)}px, 0px) rotateX(${f.rx.toFixed(3)}deg) ` +
    `rotateZ(${f.rz.toFixed(3)}deg) scale3d(${s}, ${s}, ${s}) translateX(${f.fx.toFixed(2)}px)`
  )
}

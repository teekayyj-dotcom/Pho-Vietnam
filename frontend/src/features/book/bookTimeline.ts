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
  /** The map panel on the map page, in page px from the page's top-left (fallback for the map alignment). */
  panel: Box
}

/** Axis-aligned box in px. */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/**
 * How the map page lands on the live map below (FLIP by geometry, measured in BookSection): the printed
 * mainland's box on the map page, and the box the live map's mainland occupies on the settled stage.
 * The last camera move puts the first onto the second (uniform scale + translation: the book is flat
 * and parallel to the screen by then, and both maps are the same Mercator projection up to a similarity).
 */
export interface MapAlign {
  /** Printed mainland, page px from the map page's top-left. */
  printed: Box
  /** Live mainland, px from the stage's top-left, as it sits once the next section is settled underneath. */
  target: Box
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
  /**
   * The book around the printed map, 1 → 0: boards, edges, shadows, the bridge page, the paper, gutter,
   * caption, panel and the printed sea dissolve into the cream, leaving the printed map alone (DOM only).
   */
  trim: number
  /**
   * Scale for the printed map's constant-size marks (labels, pins, strokes), in its own px: 1 → 1 / the
   * final magnification over the map zoom, so they shrink back from print size to exactly the live map's
   * screen size by the time the two maps meet (DOM only).
   */
  print: number
  /** UI opacities. */
  hint: number
  openUi: number
  skipUi: number
}

/** The handoff pose (the CodePen tilt): where the three.js book ends and the DOM spread begins. */
export const HANDOFF = { rx: 27, rz: -10 } as const

/** Start pose (the closed book lying on the page) and the "turned toward the viewer" pose. */
const START = { rx: 50, rz: -22, s: 0.86, y: 0.05 } as const
const FACING = { rx: 15, rz: -5, s: 1, y: 0 } as const

/**
 * Scroll length of the timeline in svh (the section is this + 100svh tall: the sticky stage scrolls through
 * it from `top top` to `bottom bottom`). The marks below are fractions of it; at 700svh, 0.01 ≈ 7svh.
 */
export const SCROLL_SVH = 700

/**
 * Exit into the next section, after the book timeline (in svh). The next section (JourneySection) is pulled
 * up under the sticky stage by `EXIT_SVH + 100` svh and holds its first frame there. By then the printed map
 * sits exactly on the live map's mainland, alone on the cream: the live map fades in underneath it
 * (journey-handoff, exit 0–0.4), then the stage fades out (EXIT_FADE), so the swap is a crossfade of two
 * maps already in the same place. The section is TOTAL_SVH + 100svh tall.
 */
export const EXIT_SVH = 60
export const TOTAL_SVH = SCROLL_SVH + EXIT_SVH
/** Scroll progress (0–1 over TOTAL_SVH) where the book timeline ends and the exit begins. */
export const BOOK_END = SCROLL_SVH / TOTAL_SVH

/** Part of the exit (0–1) over which the stage, i.e. the printed map, fades out onto the live map. */
export const EXIT_FADE = [0.42, 0.8] as const

/** The exit, 0 → 1, from overall scroll progress. */
export function exitProgress(p: number): number {
  return Math.min(1, Math.max(0, (p - BOOK_END) / (1 - BOOK_END)))
}

/** Progress marks of the pinned timeline (documented in the report and used by the buttons). */
export const MARKS = {
  /** 0 → turnToViewer: the closed book turns toward the viewer. */
  turnToViewer: [0, 0.12],
  /** The cover swings open around the spine (three.js), while the book settles into the handoff pose. */
  coverOpen: [0.12, 0.29],
  pose: [0.105, 0.29],
  /** Crossfade canvas → DOM spread. */
  handoff: [0.293, 0.33],
  /** Page text prints in, pages lift from the spine. */
  textIn: [0.33, 0.375],
  /** Page turn spread 1 → spread 2. */
  pageTurn: [0.43, 0.54],
  /** Narrow only: the view follows the turning page to the left (bridge) page. */
  panLeft: [0.46, 0.54],
  /**
   * The book flattens and the camera frames spread 2 (wide: both pages; narrow: the bridge page), so the
   * bridge text ("Sometimes, phở is Vietnam…") reads straight on; then it holds there to be read.
   */
  bridgeZoom: [0.555, 0.655],
  bridgeHold: [0.655, 0.8],
  /**
   * Camera from the bridge framing onto the live map: a moderate zoom while the map page slides to where
   * the live map's mainland sits (left of centre on desktop, under the header on phones), see `MapAlign`.
   */
  mapZoom: [0.8, 0.93],
  /** Meanwhile the book around the printed map dissolves into the cream (`trim`); then hold to the exit. */
  mapTrim: [0.83, 0.96],
  /** @deprecated Alias of `mapZoom`. */
  flatten: [0.8, 0.93],
} as const

/** Where "Open the book" scrolls to: spread 1 fully printed. */
export const OPEN_PROGRESS = 0.4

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

/** Height of the map page above the table (BookSection lays the page under the leaf at translateZ(T − 1)). */
const mapPageZ = (g: BookGeometry) => g.thickness - 1

/** On-screen magnification of the flat map page at wrap scale `s` (perspective included). */
function mapMagnification(s: number, g: BookGeometry): number {
  return (s * g.perspective) / (g.perspective - s * mapPageZ(g))
}

/**
 * Flat pose that shows the map page `M` times its size with its point (u, v) (page px from its top-left) at
 * stage point (sx, sy). Inverse of: screen = centre + k·(offset + s·(X + fx), offset + s·Y + y), k = M / s.
 */
function mapPose(g: BookGeometry, M: number, u: number, v: number, sx: number, sy: number) {
  const s = (M * g.perspective) / (g.perspective + M * mapPageZ(g))
  const k = M / s
  const fx = ((sx - g.stageW / 2) / k - g.offsetX) / s - u
  const y = (sy - g.stageH / 2) / k - g.offsetY - s * (v - g.pageH / 2)
  return { s, fx, y }
}

/** Where page point (u, v) of the map page shows on the stage for a flat pose. */
function mapPoint(g: BookGeometry, s: number, fx: number, y: number, u: number, v: number): [number, number] {
  const k = mapMagnification(s, g) / s
  return [
    g.stageW / 2 + k * (g.offsetX + s * (u + fx)),
    g.stageH / 2 + k * (g.offsetY + s * (v - g.pageH / 2) + y),
  ]
}

/**
 * Without a live map to land on (it has not loaded, or the page has none): the map panel, centred,
 * at most 88% of the stage. The printed box is mapped with the same similarity.
 */
export function fallbackAlign(g: BookGeometry, printed: Box = g.panel): MapAlign {
  const { panel } = g
  const M = Math.min((g.stageW * 0.88) / panel.w, (g.stageH * 0.88) / panel.h)
  const ox = g.stageW / 2 - (panel.x + panel.w / 2) * M
  const oy = g.stageH / 2 - (panel.y + panel.h / 2) * M
  return { printed, target: { x: ox + printed.x * M, y: oy + printed.y * M, w: printed.w * M, h: printed.h * M } }
}

/** Magnification that maps the printed box onto the target (mean of both axes: they agree to rounding). */
export function alignMagnification(a: MapAlign): number {
  return (a.target.w + a.target.h) / (a.printed.w + a.printed.h)
}

/**
 * Share of the stage the bridge framing may use: a little side margin, and room above for the site
 * header and below for the "Skip to the map" button.
 */
const BRIDGE_FRAME = { w: 0.92, h: 0.8 } as const

/**
 * The flat "read the bridge" framing of spread 2: the whole spread, boards included, centred on the spine
 * (wide), or the bridge page (the left page) alone, centred (narrow).
 */
export function bridgeFraming(g: BookGeometry): { s: number; fx: number } {
  const boardW = g.pageW + g.overhang
  const boardH = g.pageH + g.overhang * 2
  const w = g.narrow ? boardW : boardW * 2
  const m = Math.min((g.stageW * BRIDGE_FRAME.w) / w, (g.stageH * BRIDGE_FRAME.h) / boardH)
  return { s: depthScale(m, g), fx: g.narrow ? boardW / 2 : 0 }
}

export function computeFrame(p: number, g: BookGeometry, align: MapAlign = fallbackAlign(g)): BookFrame {
  const a = seg(p, MARKS.turnToViewer, sineInOut)
  const o = seg(p, MARKS.pose, sineInOut)
  const b = seg(p, MARKS.bridgeZoom, power2InOut)
  const m = seg(p, MARKS.mapZoom, power2InOut)

  // Horizontal framing: the closed book is centred on itself; the open book on the spine (wide) or on the
  // page in focus (narrow: one page at a time).
  const closedFx = -(g.pageW + g.overhang) / 2
  const focusFx = g.narrow ? -g.pageW / 2 + g.pageW * seg(p, MARKS.panLeft, sineInOut) : 0
  const bridge = bridgeFraming(g)

  // Up to the bridge: tilted pose → flat, framed on spread 2.
  const rx = lerp(lerp(lerp(START.rx, FACING.rx, a), HANDOFF.rx, o), 0, b)
  const rz = lerp(lerp(lerp(START.rz, FACING.rz, a), HANDOFF.rz, o), 0, b)
  let y = lerp(lerp(lerp(START.y, FACING.y, a), -0.015, o), 0, b) * g.stageH
  let s = lerp(lerp(START.s, FACING.s, a), bridge.s, b)
  let fx = lerp(lerp(closedFx, focusFx, o), bridge.fx, b)
  let print = 1

  // Bridge → live map: a camera move in screen space. The printed mainland's centre travels in a straight
  // line from where the bridge framing shows it to where the live mainland sits, while the magnification
  // grows geometrically to the one that matches the two maps (a moderate zoom: ~1.2× on desktop).
  if (m > 0) {
    const { printed, target } = align
    const u = printed.x + printed.w / 2
    const v = printed.y + printed.h / 2
    const [bx, by] = mapPoint(g, bridge.s, bridge.fx, 0, u, v)
    const M0 = mapMagnification(bridge.s, g)
    const M = M0 * (alignMagnification(align) / M0) ** m
    const pose = mapPose(g, M, u, v, lerp(bx, target.x + target.w / 2, m), lerp(by, target.y + target.h / 2, m))
    s = pose.s
    fx = pose.fx
    y = pose.y
    print = alignMagnification(align) ** -m
  }
  return {
    y,
    rx,
    rz,
    s,
    fx,
    cover: seg(p, MARKS.coverOpen, power1InOut),
    turn: seg(p, MARKS.pageTurn, power1InOut),
    skin: 1 - seg(p, MARKS.handoff),
    text: seg(p, MARKS.textIn, sineOut),
    // Pages lift from the spine after the handoff, and lie flat again as the camera frames the bridge.
    lift: seg(p, [0.33, 0.37], sineInOut) * (1 - seg(p, [0.555, 0.61], sineInOut)),
    trim: 1 - seg(p, MARKS.mapTrim, sineInOut),
    print,
    hint: 1 - seg(p, [0.008, 0.045]),
    openUi: 1 - seg(p, [0.09, 0.14]),
    skipUi: 1 - seg(p, [0.81, 0.86]),
  }
}

/** The CSS transform of the book wrap for a frame (three.js applies the same numbers). */
export function wrapTransform(f: BookFrame): string {
  // scale3d, not scale(): the depth of the page block scales with the book, as in three.js (setScalar),
  // which bridgeFraming's and mapPose's perspective corrections assume.
  const s = f.s.toFixed(4)
  return (
    `translate3d(0px, ${f.y.toFixed(2)}px, 0px) rotateX(${f.rx.toFixed(3)}deg) ` +
    `rotateZ(${f.rz.toFixed(3)}deg) scale3d(${s}, ${s}, ${s}) translateX(${f.fx.toFixed(2)}px)`
  )
}

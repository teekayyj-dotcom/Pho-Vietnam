/**
 * The book's scroll timeline as a pure function of progress (0..1) and the measured DOM geometry.
 * Both renderers read the same frame: the DOM book (CSS 3D) and the lazy three.js book. Because the pose
 * is one set of numbers applied with the same transform order in both, the three.js → DOM handoff
 * cannot drift (book-flow-research §3 option C, §4b).
 *
 * Pose = CSS `translate3d(0, y, 0) rotateX(rx) rotateZ(rz) scale3d(s, s, s) translateX(fx)` on the book wrap,
 * whose origin is the spine centre. three.js mirrors it with y flipped (see BookScene).
 */

import { LEAF_COUNT, SPREADS } from "./pages";

/** Everything measured from the DOM spread (the source of truth). Lengths in CSS px. */
export interface BookGeometry {
  /** One page (the spread is 2 × pageW). */
  pageW: number;
  pageH: number;
  /** Page block thickness (the right-hand stack). */
  thickness: number;
  /** Cover board thickness. */
  board: number;
  /** How far the cover boards overhang the pages (top, bottom, fore-edge). */
  overhang: number;
  /** CSS `perspective` of the scene, in px. */
  perspective: number;
  /** The sticky stage (= the canvas size). */
  stageW: number;
  stageH: number;
  /** Offset of the spine centre from the stage centre (normally 0). */
  offsetX: number;
  offsetY: number;
  /** One page at a time (portrait / narrow screens). */
  narrow: boolean;
}

/** One rendered state of the book. */
export interface BookFrame {
  y: number;
  rx: number;
  rz: number;
  s: number;
  fx: number;
  /** Front cover opening, 0 (closed) → 1 (flat on the left). */
  cover: number;
  /** Leaves turned so far, 0 → LEAF_COUNT; the fraction is the leaf turning now (eased per leaf). */
  turn: number;
  /** 1 = the three.js book is shown, 0 = the DOM book. */
  skin: number;
  /** Pages lifting a few degrees from the spine (DOM only, after the handoff), 0 → 1. */
  lift: number;
  /**
   * 0 → 1 as the book is framed for reading: the right-hand page stack settles to the height of the left one, so
   * the two pages of a spread show at the same size (the stack's thickness otherwise brings the right page closer
   * to the viewer, a little larger in perspective). Seen straight on, the block's edge does not show.
   */
  flat: number;
  /** Narrow screens: 1 = the left page in view, 0 = the right one. */
  left: number;
  /** UI opacities. */
  hint: number;
  openUi: number;
}

/** The handoff pose (the CodePen tilt): where the three.js book ends and the DOM spread begins. */
export const HANDOFF = { rx: 27, rz: -10 } as const;

/** Start pose (the closed book lying on the page) and the "turned toward the viewer" pose. */
const START = { rx: 50, rz: -22, s: 0.86, y: 0.05 } as const;
const FACING = { rx: 15, rz: -5, s: 1, y: 0 } as const;

/*
 * The timeline, in svh of scroll (the section is SCROLL_SVH + 100svh tall: the sticky stage scrolls through it
 * from `top top` to `bottom bottom`):
 *   the closed book turns toward the viewer, the cover opens (three.js) on the title page, already printed, the
 *   DOM book takes over,
 *   then the book flattens and the camera frames it for reading (wide: the whole spread; narrow: one page),
 *   and holds there. The book ends the page.
 * From then on the reader turns the pages (buttons, a click on the page, arrow keys): `NavState`, tweened by
 * BookSection one step at a time, at a fixed pace (client feedback 2026-12-17: scroll-turning was hard to control).
 */
const INTRO = {
  turnToViewer: [0, 84],
  pose: [73, 203],
  coverOpen: [84, 203],
  handoff: [205, 231],
  lift: [231, 259],
  /** The book flattens and the camera frames it for reading. */
  frame: [270, 340],
  liftDown: [270, 308],
  /** Narrow, spread 1's left page blank: from the landed cover to the title page. */
  panToTitle: [150, 240],
} as const;
/** Reading starts here (spread 1 framed, straight on). */
const READ_SVH = 340;
/**
 * Narrow: the view follows the cover to the left as it opens (so the opening reads), but spread 1's left page is
 * the blank inside of the cover: as the cover lands, the view pans to the right page (the title page) and
 * stays there while it is read; the first leaf then turns as usual.
 */
const FIRST_LEFT_BLANK = SPREADS[0][0] === null;
/** After the book is framed: a short hold, so it settles before the page ends. */
const HOLD_SVH = 30;

export const SCROLL_SVH = READ_SVH + HOLD_SVH;
export const TOTAL_SVH = SCROLL_SVH;

/** Where the reader is once the book is open: leaves turned (fraction = the leaf turning) and, narrow, the page. */
export interface NavState {
  turn: number;
  left: number;
}

/**
 * The resting places of the reader, in order. Wide: one per spread. Narrow: one per page (left, then right),
 * skipping the blank inside of the cover. Stop 0 is where the opening ends.
 */
export function navStops(narrow: boolean): NavState[] {
  if (!narrow) return SPREADS.map((_, k) => ({ turn: k, left: 1 }));
  const stops: NavState[] = [];
  SPREADS.forEach(([leftPage], k) => {
    if (leftPage) stops.push({ turn: k, left: 1 });
    stops.push({ turn: k, left: 0 });
  });
  return stops;
}

/**
 * Kept for JourneySection (the 2D map journey, not on the page for now), which was pulled up under the end of
 * the book. The book no longer hands over to a map.
 */
export const EXIT_SVH = 60;

/** Where "Open the book" scrolls to: spread 1 framed for reading. */
export const OPEN_PROGRESS = READ_SVH / SCROLL_SVH;

/* ---------------------------------------------------------------- easing (pure, no GSAP needed) */

type Ease = (t: number) => number;
const linear: Ease = (t) => t;
const sineInOut: Ease = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
const power1InOut: Ease = (t) =>
  t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
const power2InOut: Ease = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

/** Eased local progress of `p` inside [a, b], clamped to 0..1. */
function seg(
  p: number,
  [a, b]: readonly [number, number],
  ease: Ease = linear,
): number {
  if (p <= a) return 0;
  if (p >= b) return 1;
  return ease((p - a) / (b - a));
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Height of the cover hinge above the table: it drops from the top of the block to the table as it opens. */
export function hingeZ(cover: number, thickness: number): number {
  return thickness * (1 - cover);
}

/** Scale that makes the flat page block (top `thickness` above the table) appear `m` times its size. */
function depthScale(m: number, g: BookGeometry): number {
  return (m * g.perspective) / (g.perspective + m * g.thickness);
}

/** Share of the stage the reading framing may use: a little side margin, and room above for the site header. */
const READ_FRAME = { w: 0.92, h: 0.8 } as const;

/**
 * The flat reading framing: wide, the whole spread, boards included, centred on the spine; narrow, one page
 * (BookSection's `fx` picks which).
 */
export function readingScale(g: BookGeometry): number {
  const boardW = g.pageW + g.overhang;
  const boardH = g.pageH + g.overhang * 2;
  const m = g.narrow
    ? Math.min((g.stageW * 0.94) / g.pageW, (g.stageH * READ_FRAME.h) / boardH)
    : Math.min(
        (g.stageW * READ_FRAME.w) / (boardW * 2),
        (g.stageH * READ_FRAME.h) / boardH,
      );
  return depthScale(m, g);
}

/** Narrow, while the book opens: how far the view is on the left page (1) rather than the right one (0). */
function openingLeft(v: number): number {
  return FIRST_LEFT_BLANK ? 1 - seg(v, INTRO.panToTitle, sineInOut) : 1;
}

/**
 * The frame for scroll progress `p` and the reader's place `nav` (null = at the start). Before the book is
 * framed the opening drives the view; from then on, `nav`.
 */
export function computeFrame(
  p: number,
  g: BookGeometry,
  nav: NavState | null = null,
): BookFrame {
  const v = p * SCROLL_SVH;
  const a = seg(v, INTRO.turnToViewer, sineInOut);
  const o = seg(v, INTRO.pose, sineInOut);
  const b = seg(v, INTRO.frame, power2InOut);
  const turn = nav?.turn ?? 0;
  const left = v < READ_SVH || !nav ? openingLeft(v) : nav.left;

  // Horizontal framing: the closed book is centred on itself; the open book on the spine (wide) or on the page
  // in view (narrow: one page at a time, the one `reading` picks).
  const closedFx = -(g.pageW + g.overhang) / 2;
  const openFx = g.narrow ? g.pageW * (left - 0.5) : 0;

  // Tilted pose → flat, framed for reading.
  return {
    y: lerp(lerp(lerp(START.y, FACING.y, a), -0.015, o), 0, b) * g.stageH,
    rx: lerp(lerp(lerp(START.rx, FACING.rx, a), HANDOFF.rx, o), 0, b),
    rz: lerp(lerp(lerp(START.rz, FACING.rz, a), HANDOFF.rz, o), 0, b),
    s: lerp(lerp(START.s, FACING.s, a), readingScale(g), b),
    fx: lerp(closedFx, openFx, o),
    cover: seg(v, INTRO.coverOpen, power1InOut),
    turn,
    skin: 1 - seg(v, INTRO.handoff),
    // Pages lift from the spine after the handoff, and lie flat again as the camera frames the book.
    lift:
      seg(v, INTRO.lift, sineInOut) * (1 - seg(v, INTRO.liftDown, sineInOut)),
    flat: b,
    left,
    hint: 1 - seg(v, [5.6, 31]),
    openUi: 1 - seg(v, [63, 98]),
  };
}

/** The CSS transform of the book wrap for a frame (three.js applies the same numbers). */
export function wrapTransform(f: BookFrame): string {
  // scale3d, not scale(): the depth of the page block scales with the book, as in three.js (setScalar),
  // which spreadFraming's perspective correction assumes.
  const s = f.s.toFixed(4);
  return (
    `translate3d(0px, ${f.y.toFixed(2)}px, 0px) rotateX(${f.rx.toFixed(3)}deg) ` +
    `rotateZ(${f.rz.toFixed(3)}deg) scale3d(${s}, ${s}, ${s}) translateX(${f.fx.toFixed(2)}px)`
  );
}

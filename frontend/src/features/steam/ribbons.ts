/**
 * Geometry for the silky steam ribbons (architecture §7.5).
 *
 * A ribbon is a spine (a few anchor points, listed from its base upward) plus a perpendicular spread per
 * anchor. Each ribbon is drawn as a small bundle of fine threads that start together at the base and fan
 * out as they rise, like the fine white threads on the identity's ribbon waves.
 * Paths start at the base, so DrawSVG `0% → 100%` draws them upward.
 * When the illustrator's art arrives, replace a set's anchors (or its path data) here.
 */

type Pt = readonly [number, number]

export interface SteamThread {
  d: string
  /** Stroke width of the warm-white core, in user units. */
  width: number
  /** 0–1 peak opacity of the core. */
  weight: number
}

export interface SteamRibbon {
  threads: SteamThread[]
  /** The base point (rotation origin for the ambient sway), "x y" in user units. */
  origin: string
}

export interface SteamSet {
  ribbons: SteamRibbon[]
  /** Vertical span used by the fading gradients: base (bottom) and top y, in user units. */
  baseY: number
  topY: number
}

interface RibbonSpec {
  anchors: readonly Pt[]
  /** Perpendicular distance between neighbouring threads, per anchor. */
  spread: readonly number[]
  /** Core widths, one per thread (sets the thread count). */
  widths: readonly number[]
  /** Radians per anchor: threads cross over each other along the way, like a twisting silk ribbon. */
  twist?: number
  tension?: number
}

const round = (n: number) => Math.round(n * 10) / 10

/** Catmull-Rom through the anchors → smooth cubic Bézier path data. */
export function smoothPath(points: readonly Pt[], tension = 0.5): string {
  if (points.length < 2) return ''
  let d = `M${round(points[0][0])} ${round(points[0][1])}`
  const k = tension / 3
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2] ?? p2
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k]
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k]
    d += ` C${round(c1[0])} ${round(c1[1])} ${round(c2[0])} ${round(c2[1])} ${round(p2[0])} ${round(p2[1])}`
  }
  return d
}

function normalAt(anchors: readonly Pt[], i: number): Pt {
  const a = anchors[Math.max(0, i - 1)]
  const b = anchors[Math.min(anchors.length - 1, i + 1)]
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len = Math.hypot(dx, dy) || 1
  return [-dy / len, dx / len]
}

function buildRibbon(spec: RibbonSpec): SteamRibbon {
  const n = spec.widths.length
  const normals = spec.anchors.map((_, i) => normalAt(spec.anchors, i))
  const threads = spec.widths.map((width, s) => {
    const t = s - (n - 1) / 2
    const d = smoothPath(
      spec.anchors.map(([x, y], i) => {
        const [nx, ny] = normals[i]
        const off = t * spec.spread[i] * Math.cos(i * (spec.twist ?? 0))
        return [x + nx * off, y + ny * off] as Pt
      }),
      spec.tension,
    )
    // The middle thread carries the ribbon; outer threads are lighter.
    const weight = 0.95 - 0.3 * (Math.abs(t) / Math.max(1, (n - 1) / 2))
    return { d, width, weight }
  })
  const [ox, oy] = spec.anchors[0]
  return { threads, origin: `${ox} ${oy}` }
}

export function buildSteamSet(specs: readonly RibbonSpec[], baseY: number, topY: number): SteamSet {
  return { ribbons: specs.map(buildRibbon), baseY, topY }
}

/**
 * Hero bowl steam: three ribbons rising from the broth of the placeholder bowl
 * (`sections/hero/PhoBowlLineArt`, viewBox 0 0 420 520, broth surface ≈ y 330),
 * leaning gently left, toward the logo.
 */
export const BOWL_STEAM: SteamSet = buildSteamSet(
  [
    {
      anchors: [
        [170, 334],
        [160, 262],
        [174, 188],
        [154, 112],
        [134, 36],
      ],
      spread: [0.6, 3.5, 6, 8.5, 11],
      widths: [0.9, 1.6, 0.9],
      twist: 0.85,
      tension: 0.6,
    },
    {
      anchors: [
        [208, 338],
        [214, 262],
        [198, 184],
        [210, 106],
        [190, 28],
        [176, -24],
      ],
      spread: [0.6, 4, 7, 10, 13, 14],
      widths: [1, 2.2, 1.4, 0.9],
      twist: 0.7,
      tension: 0.6,
    },
    {
      anchors: [
        [246, 334],
        [256, 270],
        [244, 202],
        [256, 136],
        [242, 72],
      ],
      spread: [0.6, 3, 5, 7, 9],
      widths: [0.8, 1.3, 0.8],
      twist: 1,
      tension: 0.6,
    },
  ],
  338,
  -24,
)

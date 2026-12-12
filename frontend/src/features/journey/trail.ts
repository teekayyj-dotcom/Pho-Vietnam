import { type Dish, dishes, distanceKm, type LonLat } from '@/content'

import { SEA_LEG } from './beats'

/*
 * Steam-trail geometry, d3-free (d3 stays in the lazy map chunk): a uniform B-spline path generator
 * equivalent to d3-shape's `curveBasis`, the lazy S-curve between two stops, and the sea-leg waypoints.
 */

export type Pt = [number, number]

export interface TrailSegment {
  index: number
  from: Dish
  to: Dish
  /** Great-circle distance between anchors (computed, never typed by hand). */
  km: number
  /** Nam Định → Lái Thiêu: swept over the East Sea while the camera frames Hoàng Sa and Trường Sa. */
  viaSea: boolean
}

export const segments: readonly TrailSegment[] = dishes.slice(1).map((to, i) => {
  const from = dishes[i]
  return { index: i, from, to, km: distanceKm(from, to), viaSea: from.id === SEA_LEG[0] && to.id === SEA_LEG[1] }
})

/**
 * Waypoints for the sea leg, per map layout: out into the Gulf of Tonkin, offshore down the central and
 * south-central coast, round Vũng Tàu, then inland to Lái Thiêu. Portrait keeps closer in, clear of the
 * Hoàng Sa inset.
 */
export const SEA_WAYPOINTS: Record<'landscape' | 'portrait', LonLat[]> = {
  landscape: [
    [107.1, 19.4],
    [108.7, 17.3],
    [109.8, 15.3],
    [109.75, 12.8],
    [108.9, 11.0],
    [107.3, 10.15],
  ],
  portrait: [
    [106.9, 19.2],
    [107.5, 17.2],
    [108.95, 15.4],
    [109.45, 12.8],
    [108.7, 11.05],
    [107.25, 10.2],
  ],
}

const f2 = (v: number) => Math.round(v * 100) / 100

/** SVG path through `pts` as a uniform cubic B-spline (same output as d3 `line().curve(curveBasis)`). */
export function basisPath(pts: readonly Pt[]): string {
  if (pts.length === 0) return ''
  if (pts.length === 1) return `M${f2(pts[0][0])},${f2(pts[0][1])}Z`
  if (pts.length === 2) return `M${f2(pts[0][0])},${f2(pts[0][1])}L${f2(pts[1][0])},${f2(pts[1][1])}`
  let d = `M${f2(pts[0][0])},${f2(pts[0][1])}`
  let [x0, y0] = pts[0]
  let [x1, y1] = pts[1]
  const bez = (x: number, y: number) => {
    d +=
      `C${f2((2 * x0 + x1) / 3)},${f2((2 * y0 + y1) / 3)},${f2((x0 + 2 * x1) / 3)},${f2((y0 + 2 * y1) / 3)},` +
      `${f2((x0 + 4 * x1 + x) / 6)},${f2((y0 + 4 * y1 + y) / 6)}`
  }
  d += `L${f2((5 * x0 + x1) / 6)},${f2((5 * y0 + y1) / 6)}`
  for (let i = 2; i < pts.length; i++) {
    const [x, y] = pts[i]
    bez(x, y)
    ;[x0, y0, x1, y1] = [x1, y1, x, y]
  }
  bez(x1, y1)
  d += `L${f2(x1)},${f2(y1)}`
  return d
}

/** Lazy S-curve between two points: control points offset perpendicular to the chord. */
export function sCurve(a: Pt, b: Pt, bend: number): Pt[] {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len = Math.hypot(dx, dy)
  const off = len * bend
  const nx = len ? -dy / len : 0
  const ny = len ? dx / len : 1
  return [
    a,
    [a[0] + dx * 0.33 + nx * off, a[1] + dy * 0.33 + ny * off],
    [a[0] + dx * 0.66 - nx * off, a[1] + dy * 0.66 - ny * off],
    b,
  ]
}

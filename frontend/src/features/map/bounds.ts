/** Plain-geometry helpers with no d3 dependency (safe to import from the main bundle). */

export type Bounds = [[number, number], [number, number]]

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export function unionBounds(list: Bounds[]): Bounds {
  return [
    [Math.min(...list.map((b) => b[0][0])), Math.min(...list.map((b) => b[0][1]))],
    [Math.max(...list.map((b) => b[1][0])), Math.max(...list.map((b) => b[1][1]))],
  ]
}

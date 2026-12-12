/**
 * Geometry for the book → live map handoff (FLIP by geometry). Both maps are `VietnamMap` SVGs in the same
 * Mercator projection, so one box per map pins down the similarity between them: the mainland's box.
 *
 * The mainland box is the union of the province paths, Đà Nẵng and Khánh Hòa excepted: on landscape maps
 * their paths carry Hoàng Sa and Trường Sa in place, on portrait maps the islands move to insets, so
 * leaving both out gives the same box in either layout.
 *
 * Read from SVG geometry (getBBox, the camera `<g>` transform, the viewBox) and CSS layout sizes, never from
 * on-screen rects of the book: the book is under a 3D transform, the measured boxes are not.
 */
import type { Box } from './bookTimeline'

/** Provinces whose paths include an archipelago on landscape maps. */
const ISLAND_PARENTS = new Set(['48', '56'])

const px = (v: string) => Number.parseFloat(v) || 0

/** Mainland box of a map SVG, in px of the SVG's own layout box (before any CSS transform). */
function mainlandInSvg(svg: SVGSVGElement): Box | null {
  const cs = getComputedStyle(svg)
  const boxW = px(cs.width)
  const boxH = px(cs.height)
  const vb = svg.viewBox.baseVal
  if (!boxW || !boxH || !vb || !vb.width || !vb.height) return null

  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const path of svg.querySelectorAll<SVGPathElement>('path[data-code]')) {
    if (ISLAND_PARENTS.has(path.dataset.code ?? '')) continue
    const b = path.getBBox()
    if (!b.width && !b.height) continue
    x0 = Math.min(x0, b.x)
    y0 = Math.min(y0, b.y)
    x1 = Math.max(x1, b.x + b.width)
    y1 = Math.max(y1, b.y + b.height)
  }
  if (!Number.isFinite(x0)) return null

  // Camera group: translate + uniform scale (MapCamera.apply).
  const cam = svg.querySelector<SVGGElement>('g.camera')
  const m = cam?.transform.baseVal.consolidate()?.matrix
  const [a, d, e, f] = m ? [m.a, m.d, m.e, m.f] : [1, 1, 0, 0]
  // viewBox → layout box (preserveAspectRatio: xMidYMid meet).
  const k = Math.min(boxW / vb.width, boxH / vb.height)
  const ox = (boxW - vb.width * k) / 2 - vb.x * k
  const oy = (boxH - vb.height * k) / 2 - vb.y * k
  return {
    x: ox + (a * x0 + e) * k,
    y: oy + (d * y0 + f) * k,
    w: a * (x1 - x0) * k,
    h: d * (y1 - y0) * k,
  }
}

/**
 * The printed map's mainland, in page px from the map page's top-left. `panel` is the map panel's box on
 * the page; the printed SVG is centred in it at display scale `r` (book.css `.pho-print-map`).
 */
export function printedMainland(slot: HTMLElement, panel: Box, r: number): Box | null {
  const svg = slot.querySelector<SVGSVGElement>('.vn-map > svg')
  if (!svg) return null
  const box = mainlandInSvg(svg)
  const cs = getComputedStyle(svg)
  const w = px(cs.width)
  const h = px(cs.height)
  if (!box || !w || !h) return null
  const ox = panel.x + (panel.w - w * r) / 2
  const oy = panel.y + (panel.h - h * r) / 2
  return { x: ox + box.x * r, y: oy + box.y * r, w: box.w * r, h: box.h * r }
}

/** The live map's SVG in the next section (JourneySection). */
export function liveMapSvg(): SVGSVGElement | null {
  return (
    document.querySelector<SVGSVGElement>('#journey [data-journey-map-layer] .vn-map > svg') ??
    document.querySelector<SVGSVGElement>('#journey .vn-map > svg')
  )
}

/**
 * The live map's mainland as it sits once its section is settled under the book's stage (its sticky
 * container at its `top`), in px from the book stage's top-left. A uniform scale on the map layer (e.g. a
 * leftover entrance scale about its centre) is neutralised.
 */
export function liveMainland(stage: HTMLElement): Box | null {
  const svg = liveMapSvg()
  if (!svg) return null
  const box = mainlandInSvg(svg)
  if (!box) return null
  const cs = getComputedStyle(svg)
  const w = px(cs.width)
  const h = px(cs.height)
  const r = svg.getBoundingClientRect()
  if (!w || !h || !r.width) return null
  // Untransformed layout box of the svg, assuming any transform on the way is a scale about its centre.
  const left = r.left + (r.width - w) / 2
  let top = r.top + (r.height - h) / 2

  // Where it is once settled: its sticky container pinned at its `top` (the stage scrolls toward it meanwhile).
  let el: HTMLElement | null = svg.parentElement
  while (el && el.id !== 'journey') {
    const ecs = getComputedStyle(el)
    if (ecs.position === 'sticky') {
      top += px(ecs.top) - el.getBoundingClientRect().top
      break
    }
    el = el.parentElement
  }
  const s = stage.getBoundingClientRect()
  const stageTop = px(getComputedStyle(stage).top)
  return { x: left - s.left + box.x, y: top - stageTop + box.y, w: box.w, h: box.h }
}

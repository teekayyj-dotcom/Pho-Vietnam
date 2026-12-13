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

/** How a map SVG's camera-group coordinates land in px of its own layout box (before any CSS transform). */
interface SvgMapping {
  /** viewBox → layout scale and offsets (preserveAspectRatio: xMidYMid meet). */
  k: number
  ox: number
  oy: number
  /** Camera group: translate + uniform scale (MapCamera.apply). */
  a: number
  d: number
  e: number
  f: number
}

function svgMapping(svg: SVGSVGElement): SvgMapping | null {
  const cs = getComputedStyle(svg)
  const boxW = px(cs.width)
  const boxH = px(cs.height)
  const vb = svg.viewBox.baseVal
  if (!boxW || !boxH || !vb || !vb.width || !vb.height) return null
  const cam = svg.querySelector<SVGGElement>('g.camera')
  const m = cam?.transform.baseVal.consolidate()?.matrix
  const k = Math.min(boxW / vb.width, boxH / vb.height)
  return {
    k,
    ox: (boxW - vb.width * k) / 2 - vb.x * k,
    oy: (boxH - vb.height * k) / 2 - vb.y * k,
    a: m?.a ?? 1,
    d: m?.d ?? 1,
    e: m?.e ?? 0,
    f: m?.f ?? 0,
  }
}

/** Camera-group box → layout px. */
const toLayout = (m: SvgMapping, b: Box): Box => ({
  x: m.ox + (m.a * b.x + m.e) * m.k,
  y: m.oy + (m.d * b.y + m.f) * m.k,
  w: m.a * b.w * m.k,
  h: m.d * b.h * m.k,
})

/** Layout px → camera-group box. */
const fromLayout = (m: SvgMapping, b: Box): Box => ({
  x: ((b.x - m.ox) / m.k - m.e) / m.a,
  y: ((b.y - m.oy) / m.k - m.f) / m.d,
  w: b.w / (m.a * m.k),
  h: b.h / (m.d * m.k),
})

const bboxOf = (el: SVGGraphicsElement): Box => {
  const b = el.getBBox()
  return { x: b.x, y: b.y, w: b.width, h: b.height }
}

/** Mainland box of a map SVG, in px of the SVG's own layout box (before any CSS transform). */
function mainlandInSvg(svg: SVGSVGElement): Box | null {
  const m = svgMapping(svg)
  if (!m) return null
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
  return toLayout(m, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 })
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

/* ------------------------------------------------------------------------- the archipelagos' handover */

/**
 * One archipelago of the printed map that travels out of its inset to its true position. Desktop only:
 * the printed map (portrait page) shows Hoàng Sa and Trường Sa in framed insets, the live map (landscape)
 * in place. While the book dissolves, the islands leave their frame and fly, scaling, to exactly where the
 * live map draws them (relative to the mainland, which the camera aligns meanwhile); the frame fades and
 * the inset label travels with them. So at the swap both maps show the same islands in the same place.
 */
export interface IslandMorph {
  path: SVGGraphicsElement
  frame: SVGElement | null
  label: SVGGElement | null
  /** Islands in the inset, and where they must land, in the printed map's camera-group units. */
  src: Box
  dst: Box
  /** Camera-group unit → overlay (viewBox) unit, for the label. */
  a: number
}

/**
 * Measure the morphs (reads only). Empty when there is nothing to hand over: no live map yet, or both maps
 * use insets (portrait stage: the printed map is a replica of the live one, insets already coincide).
 */
export function measureIslandMorphs(slot: HTMLElement | null): IslandMorph[] {
  const printed = slot?.querySelector<SVGSVGElement>('.vn-map > svg')
  const live = liveMapSvg()
  if (!printed || !live || live.querySelector('.geo-inset')) return []
  const insets = printed.querySelectorAll<SVGGElement>('.geo-inset')
  if (!insets.length) return []
  const pm = svgMapping(printed)
  const lm = svgMapping(live)
  const P = mainlandInSvg(printed)
  const L = mainlandInSvg(live)
  if (!pm || !lm || !P || !L || !L.w) return []
  const s = P.w / L.w
  const labels = Array.from(printed.querySelectorAll<SVGGElement>('.arch-label[data-ax]'))

  const out: IslandMorph[] = []
  for (const inset of insets) {
    const parent = inset.dataset.parent
    const path = inset.querySelector<SVGGraphicsElement>('path.archipelago')
    const target = live.querySelector<SVGGraphicsElement>(`.archipelagos > path.archipelago[data-parent="${parent}"]`)
    if (!path || !target) continue
    const frame = inset.querySelector<SVGRectElement>('rect.inset-frame')
    const fb = frame ? bboxOf(frame) : null
    const t = toLayout(lm, bboxOf(target))
    const dst = fromLayout(pm, { x: P.x + (t.x - L.x) * s, y: P.y + (t.y - L.y) * s, w: t.w * s, h: t.h * s })
    const label =
      (fb &&
        labels.find((l) => {
          const ax = Number(l.dataset.ax)
          const ay = Number(l.dataset.ay)
          return ax >= fb.x && ax <= fb.x + fb.w && ay >= fb.y && ay <= fb.y + fb.h
        })) ??
      null
    out.push({ path, frame, label, src: bboxOf(path), dst, a: pm.a })
  }
  return out
}

/**
 * Apply the morphs at progress `m` (0: in the insets, 1: in place). CSS transforms only (no attribute
 * writes). `labelOpacity` hands the travelling inset labels over to the live map's own labels in the exit.
 */
export function applyIslandMorphs(items: readonly IslandMorph[], m: number, labelOpacity = 1) {
  for (const { path, frame, label, src, dst, a } of items) {
    const sc = 1 + ((Math.sqrt((dst.w * dst.h) / (src.w * src.h || 1)) || 1) - 1) * m
    const x = src.x + (dst.x - src.x) * m
    const y = src.y + (dst.y - src.y) * m
    path.style.transformOrigin = '0 0'
    path.style.scale = sc.toFixed(4)
    path.style.translate = `${(x - sc * src.x).toFixed(3)}px ${(y - sc * src.y).toFixed(3)}px`
    if (frame) frame.style.opacity = (1 - m).toFixed(3)
    if (label) {
      // The label keeps its place under the islands' centre as they travel.
      const dx = (x + (sc * src.w) / 2 - (src.x + src.w / 2)) * a
      const dy = (y + (sc * src.h) / 2 - (src.y + src.h / 2)) * a
      label.style.translate = `${dx.toFixed(2)}px ${dy.toFixed(2)}px`
      label.style.opacity = labelOpacity.toFixed(3)
    }
  }
}

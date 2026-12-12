import { gsap } from '@/lib/gsap'

import type { Bounds, Rect } from './bounds'

/** The base-coordinate point shown at the centre of the focus rect, and the zoom factor. */
export interface CameraState {
  cx: number
  cy: number
  k: number
}

/** Screen area the camera frames into (e.g. the part of the stage not covered by a chapter panel).
 *  Values ≤ 1 are fractions of the stage size, larger values are px. */
export interface FocusInsets {
  top?: number
  right?: number
  bottom?: number
  left?: number
}

export interface FrameOptions {
  /** Minimum framed span in base px, so tiny provinces keep some context. */
  minSpan?: number
  /** Share of the focus rect the bounds should fill. */
  fill?: number
  maxK?: number
}

export interface CameraTransform {
  k: number
  x: number
  y: number
}

type Listener = (t: CameraTransform, s: CameraState) => void

export const MIN_K = 0.5
export const MAX_K = 14

/** Interpolate two camera states: centre linearly, zoom geometrically (feels like a dolly, not a lurch). */
export function lerpCamera(a: CameraState, b: CameraState, t: number): CameraState {
  return {
    cx: a.cx + (b.cx - a.cx) * t,
    cy: a.cy + (b.cy - a.cy) * t,
    k: Math.exp(Math.log(a.k) + (Math.log(b.k) - Math.log(a.k)) * t),
  }
}

const resolve = (v: number | undefined, size: number) => (v === undefined ? 0 : v <= 1 ? v * size : v)

export interface CameraConfig {
  width: number
  height: number
  insets?: FocusInsets
  fullBounds: Bounds
}

/**
 * Imperative camera for the map's `<g class="camera">`. GSAP writes the transform directly (no React
 * re-render per frame, architecture §10 INP budget). One instance per (stage size, focus insets).
 */
export class MapCamera {
  state: CameraState = { cx: 0, cy: 0, k: 1 }
  private readonly width: number
  private readonly height: number
  private readonly insets: FocusInsets
  private readonly fullBounds: Bounds
  private cameraEl: SVGGElement | null = null
  private svgEl: SVGSVGElement | null = null
  private listeners = new Set<Listener>()
  private tween: gsap.core.Tween | null = null

  constructor(cfg: CameraConfig) {
    this.width = cfg.width
    this.height = cfg.height
    this.insets = cfg.insets ?? {}
    this.fullBounds = cfg.fullBounds
  }

  /** Ref callbacks for the `<g class="camera">` and the `<svg>`. */
  bindCamera = (el: SVGGElement | null) => {
    this.cameraEl = el
  }
  bindSvg = (el: SVGSVGElement | null) => {
    this.svgEl = el
  }

  focusRect(): Rect {
    const left = resolve(this.insets.left, this.width)
    const right = resolve(this.insets.right, this.width)
    const top = resolve(this.insets.top, this.height)
    const bottom = resolve(this.insets.bottom, this.height)
    return { x: left, y: top, w: Math.max(this.width - left - right, 1), h: Math.max(this.height - top - bottom, 1) }
  }

  transformOf(s: CameraState): CameraTransform {
    const f = this.focusRect()
    return { k: s.k, x: f.x + f.w / 2 - s.cx * s.k, y: f.y + f.h / 2 - s.cy * s.k }
  }

  /** Camera state that frames `bounds` (base coordinates) inside the focus rect. */
  frame(bounds: Bounds, { minSpan = 0, fill = 0.86, maxK = MAX_K }: FrameOptions = {}): CameraState {
    const f = this.focusRect()
    const bw = Math.max(bounds[1][0] - bounds[0][0], minSpan, 1)
    const bh = Math.max(bounds[1][1] - bounds[0][1], minSpan, 1)
    const k = Math.min(Math.max(Math.min(f.w / bw, f.h / bh) * fill, MIN_K), maxK)
    return { cx: (bounds[0][0] + bounds[1][0]) / 2, cy: (bounds[0][1] + bounds[1][1]) / 2, k }
  }

  /** The whole country, archipelagos (or their insets) included. */
  home(): CameraState {
    return this.frame(this.fullBounds, { fill: 0.96 })
  }

  apply(s: CameraState) {
    this.state = s
    const t = this.transformOf(s)
    this.cameraEl?.setAttribute('transform', `translate(${t.x.toFixed(2)} ${t.y.toFixed(2)}) scale(${t.k.toFixed(4)})`)
    this.svgEl?.style.setProperty('--cam-k', t.k.toFixed(4))
    for (const fn of this.listeners) fn(t, s)
  }

  /** Re-apply the current state (after a resize or a re-render that reset attributes). */
  refresh() {
    this.apply(this.state)
  }

  tweenTo(target: CameraState, { duration = 1.2, ease = 'sine.inOut' }: { duration?: number; ease?: string } = {}) {
    this.tween?.kill()
    const from = { ...this.state }
    const p = { t: 0 }
    this.tween = gsap.to(p, {
      t: 1,
      duration,
      ease,
      onUpdate: () => this.apply(lerpCamera(from, target, p.t)),
    })
    return this.tween
  }

  kill() {
    this.tween?.kill()
    this.tween = null
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
}

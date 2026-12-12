import './map.css'

import { type KeyboardEvent, use, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { useGSAP } from '@/lib/gsap'
import { cn } from '@/lib/utils'

import { ARCHIPELAGO_PARENT, type ArchipelagoId } from './archipelagos'
import { MapCamera } from './camera'
import { loadGeo } from './geo'
import { ArchipelagoLayer } from './layers/ArchipelagoLayer'
import { ExploreControls } from './layers/ExploreControls'
import { MapTooltip } from './layers/MapTooltip'
import { Overlay } from './layers/Overlay'
import { FocusRing, type ProvinceHandlers, ProvinceLayer } from './layers/ProvinceLayer'
import { SeaLayer } from './layers/SeaLayer'
import { computeFrame } from './layout'
import { MapContext, type MapContextValue } from './MapContext'
import type { MapPin, VietnamMapProps } from './types'
import { useElementSize } from './useElementSize'
import { useMapText } from './useMapText'

const NO_CODES: readonly string[] = []
const NO_PINS: readonly MapPin[] = []

/**
 * The map itself (lazy chunk: d3-geo, topojson-client and the TopoJSON fetch). Orchestrates the frame,
 * the camera and the explore state; drawing is split into layers:
 * SeaLayer → camera group [ProvinceLayer, ArchipelagoLayer, FocusRing, cameraLayer] → Overlay,
 * plus the HTML tooltip and ExploreControls.
 */
export default function VietnamMapImpl({
  mode = 'explore',
  highlightCodes = NO_CODES,
  activeCodes = NO_CODES,
  accents,
  pins = NO_PINS,
  selectedCode = null,
  onSelect,
  focusInsets,
  cameraLayer,
  children,
  className,
}: VietnamMapProps) {
  const geo = use(loadGeo())
  const text = useMapText()
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const ids = { title: `${uid}-title`, desc: `${uid}-desc`, sea: `${uid}-sea`, halo: `${uid}-halo` }

  const rootRef = useRef<HTMLDivElement>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)
  const pathRefs = useRef(new Map<string, SVGPathElement>())

  const { width, height } = useElementSize(rootRef)
  const ready = width > 0 && height > 0
  // Until measured, compute from a nominal size (never 0×0, which yields NaN projections); nothing renders meanwhile.
  const frame = useMemo(() => computeFrame(geo, ready ? width : 800, ready ? height : 800), [geo, ready, width, height])
  const interactive = mode === 'explore'

  /* ---------- camera ---------- */
  const camera = useMemo(
    () => new MapCamera({ width: frame.width, height: frame.height, insets: focusInsets, fullBounds: frame.fullBounds }),
    [frame, focusInsets],
  )
  useLayoutEffect(() => {
    // Journey mode: the driver owns the camera. Explore / overview: the whole country, reset on resize.
    if (mode === 'journey') return
    camera.kill()
    camera.apply(camera.home())
  }, [camera, mode])
  useGSAP(() => () => camera.kill(), { dependencies: [camera] })

  /* ---------- explore state ---------- */
  const order = geo.northToSouth
  const [rovingCode, setRovingCode] = useState<string>(() => order[0])
  const [hoverCode, setHoverCode] = useState<string | null>(null)
  const [focusCode, setFocusCode] = useState<string | null>(null)
  const tipCode = hoverCode ?? focusCode

  const moveTooltip = (clientX: number, clientY: number) => {
    const root = rootRef.current
    const tip = tooltipRef.current
    if (!root || !tip) return
    const r = root.getBoundingClientRect()
    tip.style.transform = `translate(${Math.round(clientX - r.left)}px, ${Math.round(clientY - r.top - 14)}px) translate(-50%, -100%)`
  }

  const focusProvince = (code: string) => {
    setRovingCode(code)
    pathRefs.current.get(code)?.focus()
  }

  const onKeyDown = (e: KeyboardEvent<SVGPathElement>, code: string) => {
    const i = order.indexOf(code)
    const next: Record<string, string | undefined> = {
      ArrowDown: order[Math.min(i + 1, order.length - 1)],
      ArrowRight: order[Math.min(i + 1, order.length - 1)],
      ArrowUp: order[Math.max(i - 1, 0)],
      ArrowLeft: order[Math.max(i - 1, 0)],
      Home: order[0],
      End: order[order.length - 1],
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onSelect?.(code)
    } else if (e.key === 'Escape') {
      onSelect?.(null)
    } else if (next[e.key]) {
      e.preventDefault()
      focusProvince(next[e.key] as string)
    }
  }

  const handlers: ProvinceHandlers = {
    select: (code) => {
      setRovingCode(code)
      onSelect?.(code)
    },
    keyDown: onKeyDown,
    focus: (code) => {
      setFocusCode(code)
      setRovingCode(code)
      const b = pathRefs.current.get(code)?.getBoundingClientRect()
      if (b) moveTooltip(b.left + b.width / 2, b.top)
    },
    blur: (code) => setFocusCode((c) => (c === code ? null : c)),
    hover: setHoverCode,
    pointerMove: (e) => moveTooltip(e.clientX, e.clientY),
  }

  /* ---------- derived ---------- */
  const highlight = useMemo(() => new Set(highlightCodes), [highlightCodes])
  const active = useMemo(() => new Set(activeCodes), [activeCodes])
  const archState = (id: ArchipelagoId) => {
    const parent = ARCHIPELAGO_PARENT[id]
    return {
      hover: interactive && (hoverCode === parent || focusCode === parent) ? (true as const) : undefined,
      active: active.has(parent) || selectedCode === parent,
    }
  }
  const ctx = useMemo<MapContextValue>(() => ({ mode, geo, frame, camera }), [mode, geo, frame, camera])

  return (
    <MapContext value={ctx}>
      <div
        ref={rootRef}
        className={cn('vn-map relative size-full', className)}
        data-layout={frame.layout}
        data-mode={mode}
      >
        {ready ? (
          <>
            <svg
              ref={camera.bindSvg}
              viewBox={`0 0 ${frame.width} ${frame.height}`}
              width={frame.width}
              height={frame.height}
              className="absolute inset-0 block size-full select-none"
              {...(interactive
                ? { role: 'group', 'aria-labelledby': ids.title, 'aria-describedby': ids.desc }
                : { role: 'img', 'aria-labelledby': `${ids.title} ${ids.desc}` })}
            >
              <title id={ids.title}>{text.t('map:title')}</title>
              <desc id={ids.desc}>
                {text.t('map:description')}
                {interactive ? ` ${text.t('map:keyboardHint')}` : ''}
              </desc>

              <SeaLayer frame={frame} seaId={ids.sea} haloId={ids.halo} />

              <g ref={camera.bindCamera} className="camera">
                <ProvinceLayer
                  frame={frame}
                  interactive={interactive}
                  highlight={highlight}
                  active={active}
                  accents={accents}
                  hoverCode={hoverCode}
                  selectedCode={selectedCode}
                  rovingCode={rovingCode}
                  labelOf={text.provinceLabel}
                  pathRefs={pathRefs}
                  on={handlers}
                />
                <ArchipelagoLayer
                  frame={frame}
                  interactive={interactive}
                  stateOf={archState}
                  a11yLabel={(id) => text.archipelago(id).a11y}
                  onSelect={handlers.select}
                />
                <FocusRing d={interactive && focusCode ? frame.provincePaths.get(focusCode) : undefined} />
                {cameraLayer}
              </g>

              <Overlay
                frame={frame}
                camera={camera}
                pins={pins}
                seaLabel={text.t('map:bienDong')}
                archipelago={text.archipelago}
                haloId={ids.halo}
              />
            </svg>

            {interactive ? (
              <>
                <MapTooltip ref={tooltipRef} code={tipCode} text={text} />
                <ExploreControls camera={camera} frame={frame} selectedCode={selectedCode} text={text} />
              </>
            ) : null}

            {children}
          </>
        ) : null}
      </div>
    </MapContext>
  )
}

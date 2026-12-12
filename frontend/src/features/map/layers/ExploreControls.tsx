import { Maximize2, Minus, Plus } from 'lucide-react'

import { prefersReducedMotion } from '@/lib/motion'

import type { MapCamera } from '../camera'
import type { MapFrame } from '../layout'
import type { MapText } from '../useMapText'

export interface ExploreControlsProps {
  camera: MapCamera
  frame: MapFrame
  selectedCode: string | null
  text: MapText
}

const ZOOM_STEP = 1.6

/**
 * Explicit "+ / − / whole country" buttons for explore mode (no custom pinch-zoom, architecture §6.7).
 * Zooming in centres on the selected province when there is one. Placed at the bottom-left of the
 * camera's focus rect (12px in), i.e. clear of any area excluded by `focusInsets`.
 */
export function ExploreControls({ camera, frame, selectedCode, text }: ExploreControlsProps) {
  const zoom = (factor: number) => {
    const s = camera.state
    const home = camera.home()
    const k = factor === 0 ? home.k : Math.min(Math.max(s.k * factor, home.k), home.k * 10)
    let { cx, cy } = s
    if (selectedCode && factor > 1) {
      const f = frame.provinces.find((p) => p.id === selectedCode)
      if (f) [cx, cy] = frame.path.centroid(f)
    }
    if (k <= home.k + 1e-6) ({ cx, cy } = home)
    const target = { cx, cy, k }
    if (prefersReducedMotion()) {
      camera.kill()
      camera.apply(target)
    } else camera.tweenTo(target, { duration: 0.7, ease: 'power1.out' })
  }

  // Bottom-left corner of the focus rect, so the buttons never sit under a panel or a bottom sheet.
  const f = camera.focusRect()
  const place = { left: Math.round(f.x) + 12, bottom: Math.round(frame.height - (f.y + f.h)) + 12 }

  const buttons = [
    ['zoomIn', ZOOM_STEP, Plus],
    ['zoomOut', 1 / ZOOM_STEP, Minus],
    ['reset', 0, Maximize2],
  ] as const

  return (
    <div
      role="group"
      aria-label={text.t('map:controls.label')}
      className="absolute z-(--z-hud) flex flex-col gap-1.5"
      style={place}
    >
      {buttons.map(([key, factor, Icon]) => (
        <button
          key={key}
          type="button"
          onClick={() => zoom(factor)}
          aria-label={text.t(`map:controls.${key}`)}
          title={text.t(`map:controls.${key}`)}
          className="inline-flex size-11 items-center justify-center rounded-md border border-ink/15 bg-steam/90 text-ink transition-colors hover:bg-sand-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-deep"
        >
          <Icon aria-hidden="true" className="size-4" />
        </button>
      ))}
    </div>
  )
}

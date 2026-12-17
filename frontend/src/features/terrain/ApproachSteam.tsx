import type { CSSProperties, Ref } from 'react'

import './approach-steam.css'

/*
 * The steam of the terrain approach (useScrollTour, "Approach"). Moved only by the CSS variables the scroll tour
 * writes on the layer root, so no React render per frame:
 *   --steam-s      0..2  the way in: 0..1 while the section comes up the screen (raw scroll), 1..2 while the camera
 *                        comes down (with the scroll). 0 = no steam at all.
 *   --steam-enter  0..1  the section coming up the screen (raw scroll)
 *   --steam-veil   0..1  opacity of the wash over the whole screen
 *   --steam-out    1..0  the steam thinning as the camera comes down
 *
 * Nothing at first. The event intro (HeroSection) is held still meanwhile and the map section comes up over it transparent, so
 * there is no edge to hide and the steam needs none either: a warm glow wells up from the bottom of the screen,
 * columns of steam rise out of it one after the other, widening and thinning as they go, and the whole screen
 * whitens evenly until it is all steam. Then the map shows under it, and as the camera comes down the steam thins
 * and the last columns rise past it. Each column also sways on its own clock
 * (a CSS animation), so the steam stays alive when the scroll stops. Warm-white steam (brief §3: "hơi nước màu
 * trắng ấm"; guardrail G1). Plain radial gradients moved by transform and faded by opacity: no blur filter.
 */

const STEAM = '255 253 248' // --color-steam
const WARM = '241 230 192' // --color-gold-pale

/** How much of the way in (`--steam-s`) one column takes to rise through the screen. */
const RISE_SPAN = 1.05

type Column = {
  /** Left edge (% of the screen) and size (vmax × svh) of the column. */
  left: number
  width: number
  height: number
  /** Where on the way in (`--steam-s`) it starts to rise from below the screen. */
  delay: number
  rgb: string
  /** Sway: period (s) and reach (vw, signed). */
  sway: number
  reach: number
}

const COLUMNS: Column[] = [
  { left: -10, width: 60, height: 85, delay: 0, rgb: STEAM, sway: 7, reach: 3 },
  { left: 46, width: 55, height: 80, delay: 0.06, rgb: WARM, sway: 8.5, reach: -3 },
  { left: 16, width: 68, height: 90, delay: 0.14, rgb: STEAM, sway: 9, reach: 2.5 },
  { left: 62, width: 58, height: 85, delay: 0.2, rgb: STEAM, sway: 7.5, reach: -2.5 },
  { left: -18, width: 64, height: 90, delay: 0.28, rgb: WARM, sway: 10, reach: 3 },
  { left: 30, width: 74, height: 95, delay: 0.36, rgb: STEAM, sway: 8, reach: -3 },
  { left: 70, width: 54, height: 80, delay: 0.44, rgb: STEAM, sway: 9.5, reach: 2 },
  { left: 4, width: 80, height: 95, delay: 0.5, rgb: STEAM, sway: 11, reach: -2 },
]

/** The way in (`--steam-s`) by which every column has risen out of the screen. */
export const STEAM_DONE = Math.max(...COLUMNS.map((c) => c.delay)) + RISE_SPAN

/** One column: rises from just below the screen to just above it, widening; fades in fast and out slowly. */
function columnStyle(c: Column): CSSProperties {
  const p = 'var(--p)'
  return {
    '--p': `clamp(0, calc((var(--steam-s, 0) - ${c.delay}) / ${RISE_SPAN}), 1)`,
    left: `${c.left}%`,
    top: '100%',
    width: `${c.width}vmax`, // vmax: as wide on a tall phone screen as on a wide one, never a thin streak
    height: `${c.height}svh`,
    opacity: `calc(min(1, ${p} * 4, (1 - ${p}) * 2.2) * 0.9)`,
    transform: `translate3d(0, calc(${p} * -${100 + c.height}svh), 0) scale(calc(0.55 + ${p} * 1.1), calc(0.8 + ${p} * 0.5))`,
  } as CSSProperties
}

/**
 * The steam over the screen during the way in to the map. Fixed to the viewport (above the event intro and the map,
 * under the header); the scroll tour hides it whenever there is no steam to draw.
 */
export function ApproachSteam({ ref }: { ref?: Ref<HTMLDivElement> }) {
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
      style={{ visibility: 'hidden' }}
    >
      {/* Glow welling up from the bottom (no edge: one wide radial gradient), gone as the camera comes down */}
      <div
        className="absolute left-1/2 top-full h-[110svh] w-[170vw] will-change-transform"
        style={{
          opacity: 'calc(clamp(0, var(--steam-enter, 0) * 2.5, 1) * var(--steam-out, 1))',
          transform: 'translate3d(-50%, calc(-35svh - var(--steam-enter, 0) * 45svh), 0)',
          backgroundImage: `radial-gradient(closest-side, rgb(${WARM} / 0.75), rgb(${STEAM} / 0.45) 55%, rgb(${STEAM} / 0))`,
        }}
      />
      {/* Even wash over the whole screen: the steam thickening, then thinning */}
      <div className="absolute inset-0" style={{ backgroundColor: `rgb(${STEAM})`, opacity: 'var(--steam-veil, 0)' }} />
      {COLUMNS.map((c, i) => (
        <div key={i} className="absolute will-change-transform" style={columnStyle(c)}>
          <div
            className="approach-steam-sway absolute inset-0"
            style={
              {
                '--sway-reach': `${c.reach}vw`,
                animationDuration: `${c.sway}s`,
                backgroundImage: `radial-gradient(closest-side, rgb(${c.rgb} / 0.9), rgb(${c.rgb} / 0.45) 50%, rgb(${c.rgb} / 0))`,
              } as CSSProperties
            }
          />
        </div>
      ))}
    </div>
  )
}

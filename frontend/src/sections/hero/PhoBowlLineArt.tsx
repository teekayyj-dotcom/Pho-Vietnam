import { BOWL_STEAM, SteamRibbons } from '@/features/steam'
import { cn } from '@/lib/utils'

/**
 * PLACEHOLDER line art: a phở bowl in white fine line (architecture §8.4), with the steam ribbons
 * rising from its broth. To be replaced by the illustrator's SVG (keep the viewBox, or update
 * `BOWL_STEAM` in features/steam/ribbons.ts to match the new broth position).
 *
 * Hooks for the hero motion:
 * - `[data-bowl-line]`   every stroke of the bowl (drawn with DrawSVG)
 * - `[data-bowl-steam]`  the steam group (rises and thins on scroll)
 * - steam ribbons: see `SteamRibbons`
 *
 * Strokes use `vector-effect: non-scaling-stroke`, so they stay 1–1.5 px at any size.
 */

const LINES: readonly { d: string; w?: number; o?: number }[] = [
  // Rim (outer ellipse) and lip
  { d: 'M32 340 A168 32 0 1 0 368 340 A168 32 0 1 0 32 340', w: 1.5 },
  { d: 'M46 341 A154 25 0 1 1 354 341 A154 25 0 1 1 46 341', w: 1, o: 0.7 },
  // Body, decorative band, foot, base shadow line
  { d: 'M32 343 C36 404 96 456 200 462 C304 456 364 404 368 343', w: 1.5 },
  { d: 'M60 392 C114 428 286 428 340 392', w: 1, o: 0.55 },
  { d: 'M72 410 C126 440 274 440 328 410', w: 1, o: 0.35 },
  { d: 'M146 458 C148 472 152 480 160 484 L240 484 C248 480 252 472 254 458', w: 1.25 },
  { d: 'M126 490 C166 498 234 498 274 490', w: 1, o: 0.5 },
  // Noodles in the broth
  { d: 'M84 346 C112 334 132 356 160 344 C188 332 210 356 238 344 C262 334 284 352 312 342', w: 1.1 },
  { d: 'M98 356 C124 346 148 362 176 354 C204 346 226 364 254 354 C276 347 292 356 304 352', w: 1, o: 0.8 },
  { d: 'M108 334 C134 324 156 340 184 332 C210 324 232 340 260 330 C278 324 292 330 300 328', w: 1, o: 0.8 },
  // Herbs: two leaves with their midribs
  { d: 'M262 334 C266 320 282 312 298 314 C294 328 280 336 262 334 Z', w: 1.1 },
  { d: 'M262 334 C274 326 286 319 298 314', w: 1, o: 0.7 },
  { d: 'M104 342 C112 330 128 326 142 330 C134 342 120 346 104 342 Z', w: 1.1 },
  { d: 'M104 342 C116 337 130 332 142 330', w: 1, o: 0.7 },
  // Spring onion rings and a slice of beef
  { d: 'M196 330 a9 5 0 1 0 18 0 a9 5 0 1 0 -18 0', w: 1 },
  { d: 'M222 341 a7 4 0 1 0 14 0 a7 4 0 1 0 -14 0', w: 1 },
  { d: 'M150 331 C160 322 182 322 192 327 C184 337 162 339 150 331 Z', w: 1, o: 0.85 },
  // Chopsticks resting across the bowl, tips in the noodles
  { d: 'M394.4 237.4 L235.3 336.8 L236.7 339.2 L397.6 242.6 Z', w: 1.1 },
  { d: 'M400.6 259.4 L245.3 346.8 L246.7 349.2 L403.4 264.6 Z', w: 1.1 },
]

export function PhoBowlLineArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 420 520"
      className={cn('overflow-visible', className)}
      aria-hidden="true"
      focusable="false"
    >
      <g data-bowl-steam="">
        <SteamRibbons set={BOWL_STEAM} tone="stage" />
      </g>
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        {LINES.map((line, i) => (
          <path
            key={i}
            data-bowl-line=""
            d={line.d}
            strokeWidth={line.w ?? 1.25}
            strokeOpacity={line.o ?? 1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>
    </svg>
  )
}

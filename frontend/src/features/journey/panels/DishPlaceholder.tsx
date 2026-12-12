import { cn } from '@/lib/utils'

/*
 * Stand-in for a dish with no photo yet: an identity card, not a fake photo.
 * Teal stage gradient, the chapter number in the gold gradient, and a white line-art bowl in the
 * identity's hand (one fine stroke, steam ribbons in gold-pale; architecture §8.4). Decorative only:
 * the panel's heading names the dish. Paths marked `data-draw` are drawn by the panel's enter motion.
 */
export function DishPlaceholder({ number, className }: { number: string; className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('@container relative size-full overflow-hidden', className)}
      style={{ backgroundImage: 'var(--gradient-stage)' }}
    >
      <span
        className="absolute top-[7%] left-[7%] bg-clip-text font-display text-[clamp(1.25rem,17cqw,4.5rem)] leading-[1.15] font-bold text-transparent tabular-nums"
        style={{ backgroundImage: 'var(--gradient-gold)' }}
      >
        {number}
      </span>

      <svg
        viewBox="0 0 240 160"
        className="absolute right-[6%] bottom-[10%] w-[66%] max-w-[22rem] overflow-visible"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <g stroke="var(--color-gold-pale)" strokeWidth="1.25" opacity="0.75" vectorEffect="non-scaling-stroke">
          <path data-draw d="M100 58C92 47 108 38 100 24" vectorEffect="non-scaling-stroke" />
          <path data-draw d="M120 55C110 41 130 32 120 14" vectorEffect="non-scaling-stroke" />
          <path data-draw d="M140 58C132 47 148 39 140 27" vectorEffect="non-scaling-stroke" />
        </g>
        <g stroke="var(--color-steam)" strokeWidth="1.25">
          <ellipse data-draw cx="120" cy="78" rx="78" ry="14" vectorEffect="non-scaling-stroke" />
          <path data-draw d="M42 80C46 118 84 136 120 136C156 136 194 118 198 80" vectorEffect="non-scaling-stroke" />
          <path data-draw d="M101 135.5L104 144H136L139 135.5" vectorEffect="non-scaling-stroke" />
          <path
            d="M48 97C74 109 166 109 192 97"
            strokeDasharray="0.5 6"
            strokeWidth="1.75"
            opacity="0.7"
            vectorEffect="non-scaling-stroke"
          />
          <path data-draw d="M62 79C71 74 79 84 88 79S105 74 114 79S131 84 140 79S157 74 166 79S174 82 178 80" vectorEffect="non-scaling-stroke" />
          <path data-draw d="M84 76C88 66 101 63 108 67C102 75 92 78 84 76Z" vectorEffect="non-scaling-stroke" />
          <path data-draw d="M84 76L103 69" vectorEffect="non-scaling-stroke" />
          <path data-draw d="M134 44L228 101" vectorEffect="non-scaling-stroke" />
          <path data-draw d="M142 38L233 94" vectorEffect="non-scaling-stroke" />
        </g>
      </svg>

      <svg
        viewBox="0 0 400 40"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 h-[14%] w-full"
        fill="none"
      >
        <path d="M0 28C70 12 130 38 200 24S330 10 400 22" stroke="var(--color-gold)" strokeOpacity="0.35" vectorEffect="non-scaling-stroke" />
        <path d="M0 34C80 20 140 42 210 30S340 18 400 30" stroke="var(--color-steam)" strokeOpacity="0.2" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  )
}

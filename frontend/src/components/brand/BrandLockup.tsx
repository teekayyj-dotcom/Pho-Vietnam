import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'

import logoGold from '@/assets/identity/logo-gold.png'
import { stripLangTags } from '@/lib/text'
import { cn } from '@/lib/utils'

/** Intrinsic size of the interim artwork (low-res PNG): keep it ≤ ~420 CSS px wide. */
const LOGO_WIDTH = 324
const LOGO_HEIGHT = 166

export type BrandLockupVariant = 'gold' | 'teal'
export type BrandLockupSize = 'sm' | 'md' | 'lg'

export interface BrandLockupProps {
  /** `gold`: the metallic artwork, for the teal stage. `teal`: the same artwork filled with teal-deep, for cream. */
  variant?: BrandLockupVariant
  /** sm: header (120 px, the provisional minimum). md: gate. lg: hero-scale, capped at 420 px. */
  size?: BrandLockupSize
  /** Hide from assistive tech (e.g. a second, cross-fading copy of the logo). */
  decorative?: boolean
  className?: string
}

const SIZES: Record<BrandLockupSize, string> = {
  sm: 'w-[7.5rem]',
  md: 'w-[clamp(12rem,42vw,18rem)]',
  lg: 'w-[clamp(15rem,60vw,26.25rem)]',
}

const MASK_STYLE: CSSProperties = {
  aspectRatio: `${LOGO_WIDTH} / ${LOGO_HEIGHT}`,
  maskImage: `url(${logoGold})`,
  WebkitMaskImage: `url(${logoGold})`,
  maskSize: 'contain',
  WebkitMaskSize: 'contain',
  maskRepeat: 'no-repeat',
  WebkitMaskRepeat: 'no-repeat',
  maskPosition: 'center',
  WebkitMaskPosition: 'center',
}

/**
 * The logo (architecture §8.3), always the identity artwork, never re-typeset as live text.
 * Interim: one low-res gold PNG; `teal` renders it as a CSS mask filled with `--color-teal-deep`
 * until the designer supplies SVGs for every variant. Swap the files here, in one place.
 */
export function BrandLockup({ variant = 'gold', size = 'md', decorative = false, className }: BrandLockupProps) {
  const { t } = useTranslation()
  const label = stripLangTags(t('brand.logoAlt'))

  if (variant === 'teal') {
    return (
      <span
        role={decorative ? undefined : 'img'}
        aria-label={decorative ? undefined : label}
        aria-hidden={decorative || undefined}
        style={MASK_STYLE}
        className={cn('block bg-teal-deep forced-color-adjust-none', SIZES[size], className)}
      />
    )
  }

  return (
    <img
      src={logoGold}
      alt={decorative ? '' : label}
      aria-hidden={decorative || undefined}
      width={LOGO_WIDTH}
      height={LOGO_HEIGHT}
      decoding="async"
      draggable={false}
      className={cn('block h-auto max-w-full select-none', SIZES[size], className)}
    />
  )
}

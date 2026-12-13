import { useTranslation } from 'react-i18next'

import logoDark from '@/assets/identity/logo-dark.png'
import logoLight from '@/assets/identity/logo-light.png'
import { stripLangTags } from '@/lib/text'
import { cn } from '@/lib/utils'

/** Intrinsic size of the final artwork (docs/source/Logo_final/1x, 566 × 379 PNG). */
const LOGO_WIDTH = 566
const LOGO_HEIGHT = 379

export type BrandLockupVariant = 'stage' | 'cream'
export type BrandLockupSize = 'sm' | 'md' | 'lg'

export interface BrandLockupProps {
  /**
   * `stage`: for the dark teal stage (cream "Việt Nam", white tagline, composed from the final layers).
   * `cream`: the final lockup as delivered (brown "Việt Nam", teal tagline), for light backgrounds.
   */
  variant?: BrandLockupVariant
  /** sm: header. md: gate. lg: hero scale. Sized for about the same height as the former logo. */
  size?: BrandLockupSize
  /** Hide from assistive tech (e.g. a second, cross-fading copy of the logo). */
  decorative?: boolean
  className?: string
}

const SIZES: Record<BrandLockupSize, string> = {
  sm: 'w-[5.75rem]',
  md: 'w-[clamp(9.25rem,32vw,14rem)]',
  lg: 'w-[clamp(11.5rem,46vw,20rem)]',
}

/** The artwork for each background (the loader, hero, coming-soon page and book cover import logo-dark.png directly). */
const LOGO_SRC: Record<BrandLockupVariant, string> = { stage: logoDark, cream: logoLight }

/**
 * The logo (architecture §8.3), always the identity artwork, never re-typeset as live text.
 * Final lockup from docs/source/Logo_final (2026-12-13). Swap the files here, in one place.
 */
export function BrandLockup({ variant = 'stage', size = 'md', decorative = false, className }: BrandLockupProps) {
  const { t } = useTranslation()
  const label = stripLangTags(t('brand.logoAlt'))

  return (
    <img
      src={LOGO_SRC[variant]}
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

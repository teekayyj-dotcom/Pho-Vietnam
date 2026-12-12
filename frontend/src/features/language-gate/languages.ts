import { SUPPORTED_LANGUAGES, type AppLanguage } from '@/i18n'

export interface LanguageOption {
  lng: AppLanguage
  /** Short code shown in the header switch (a Latin abbreviation, identical in every UI language). */
  code: string
}

const CODES: Record<AppLanguage, string> = { en: 'EN', th: 'TH', vi: 'VI' }

/**
 * Options in lockup order: English · ภาษาไทย · Tiếng Việt (architecture §5.1).
 * The visible self-names come from `language.<lng>` read in that language (`t(key, { lng })`),
 * so each label is written in its own script and carries its own `lang` attribute.
 */
export const LANGUAGE_OPTIONS: readonly LanguageOption[] = SUPPORTED_LANGUAGES.map((lng) => ({
  lng,
  code: CODES[lng],
}))

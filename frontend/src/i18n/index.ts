import i18n, { type BackendModule, type ReadCallback } from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'

import { stripLangTags } from '@/lib/text'

import en from './locales/en.json'
import th from './locales/th.json'
import vi from './locales/vi.json'

/** Lockup order: English · ภาษาไทย · Tiếng Việt */
export const SUPPORTED_LANGUAGES = ['en', 'th', 'vi'] as const
export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number]
export const DEFAULT_LANGUAGE: AppLanguage = 'en'

/** localStorage key holding the language the user explicitly picked in the gate or switch. */
export const LANGUAGE_STORAGE_KEY = 'pho-thai.lang'

export function isAppLanguage(value: unknown): value is AppLanguage {
  return typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value)
}

/** The persisted choice, or null (first visit / storage unavailable). */
export function getStoredLanguage(): AppLanguage | null {
  try {
    const v = localStorage.getItem(LANGUAGE_STORAGE_KEY)
    return isAppLanguage(v) ? v : null
  } catch {
    return null
  }
}

/** True once the user has chosen a language (the gate is skipped on later visits). */
export function hasChosenLanguage(): boolean {
  return getStoredLanguage() !== null
}

/** Pre-highlight for the gate only: vi* → vi, th* → th, anything else → en. The visitor still confirms. */
export function suggestLanguage(): AppLanguage {
  const langs = typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language])
  for (const l of langs) {
    const base = l?.toLowerCase().split('-')[0]
    if (base === 'vi' || base === 'th') return base
  }
  return 'en'
}

let sessionChoice: AppLanguage | null = null
/** The choice made in this session even when storage is unavailable (private mode). */
export function getSessionLanguage(): AppLanguage | null {
  return getStoredLanguage() ?? sessionChoice
}

/** Persist and apply a language. Routing (`/:lang`) is updated by the caller. */
export async function chooseLanguage(lng: AppLanguage): Promise<void> {
  sessionChoice = lng
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lng)
  } catch {
    // storage unavailable (private mode) — choice lasts for this session only
  }
  if (i18n.resolvedLanguage !== lng) await i18n.changeLanguage(lng)
}

/* ------------------------------------------------------------------------------------------------
 * Editorial namespaces: src/content/locales/{lng}/{namespace}.json (owned by the content workstream).
 * Each file becomes a namespace named after the file (styles.json → 'styles'), loaded lazily per
 * language through a tiny i18next backend. The UI namespace ('translation') stays bundled.
 * ---------------------------------------------------------------------------------------------- */
const contentLoaders = import.meta.glob<Record<string, unknown>>('../content/locales/*/*.json', {
  import: 'default',
})

function parseContentPath(path: string): { lng: string; ns: string } | null {
  const m = /\/locales\/([^/]+)\/([^/]+)\.json$/u.exec(path)
  return m ? { lng: m[1], ns: m[2] } : null
}

/** All editorial namespaces that exist for the reference language (en). */
export const CONTENT_NAMESPACES: string[] = Array.from(
  new Set(
    Object.keys(contentLoaders)
      .map(parseContentPath)
      .filter((p): p is { lng: string; ns: string } => p !== null)
      .map((p) => p.ns),
  ),
).sort()

const ContentBackend: BackendModule = {
  type: 'backend',
  init() {},
  read(language: string, namespace: string, callback: ReadCallback) {
    const key = Object.keys(contentLoaders).find((p) => {
      const parsed = parseContentPath(p)
      return parsed?.lng === language && parsed.ns === namespace
    })
    if (!key) {
      callback(null, {})
      return
    }
    contentLoaders[key]()
      .then((data) => callback(null, data as Parameters<ReadCallback>[1]))
      .catch((err: unknown) => callback(err instanceof Error ? err.message : String(err), false))
  },
}

/* ------------------------------------------------------------------------------------------------ */

function syncDocument(lng: string) {
  const lang = isAppLanguage(lng) ? lng : DEFAULT_LANGUAGE
  document.documentElement.lang = lang
  const t = i18n.getFixedT(lang)
  document.title = stripLangTags(t('meta.title'))
  const description = stripLangTags(t('meta.description'))
  let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]')
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = 'description'
    document.head.append(meta)
  }
  meta.content = description
}

i18n.on('languageChanged', syncDocument)

void i18n
  .use(ContentBackend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      th: { translation: th },
      vi: { translation: vi },
    },
    // Bundled UI strings + lazily loaded editorial namespaces.
    partialBundledLanguages: true,
    ns: ['translation', ...CONTENT_NAMESPACES],
    defaultNS: 'translation',
    supportedLngs: [...SUPPORTED_LANGUAGES],
    fallbackLng: DEFAULT_LANGUAGE,
    nonExplicitSupportedLngs: false,
    load: 'languageOnly',
    // URL (/en, /th, /vi) first, then the explicit persisted choice. First-time visitors at `/` see the gate.
    detection: {
      order: ['path', 'localStorage'],
      lookupFromPathIndex: 0,
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      caches: [],
    },
    interpolation: { escapeValue: false },
    react: {
      useSuspense: true,
      bindI18nStore: 'added',
      transKeepBasicHtmlNodesFor: ['br', 'strong', 'em'],
    },
  })

export default i18n

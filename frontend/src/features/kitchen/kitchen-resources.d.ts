import type kitchen from '@/content/locales/en/kitchen.json'

/** Registers the `kitchen` editorial namespace's key shape with i18next (see src/i18n/i18next.d.ts). */
declare global {
  interface PhoContentResources {
    kitchen: typeof kitchen
  }
}

export {}

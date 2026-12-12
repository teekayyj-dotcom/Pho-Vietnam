import type dishes from './locales/en/dishes.json'
import type map from './locales/en/map.json'

/** Registers the editorial namespaces' key shapes with i18next (see src/i18n/i18next.d.ts). */
declare global {
  interface PhoContentResources {
    map: typeof map
    dishes: typeof dishes
  }
}

export {}

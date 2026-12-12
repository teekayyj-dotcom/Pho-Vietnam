import 'i18next'

import type en from './locales/en.json'

declare global {
  /**
   * Editorial namespaces (src/content/locales/{lng}/{ns}.json) register their key shape here by
   * declaration merging, from the content workstream's own .d.ts, e.g.:
   *
   *   import type styles from '@/content/locales/en/styles.json'
   *   declare global { interface PhoContentResources { styles: typeof styles } }
   *
   * Until a namespace is registered, `useTranslation('<ns>')` will not type-check.
   */
  interface PhoContentResources {}
}

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation'
    resources: { translation: typeof en } & PhoContentResources
  }
}

/// <reference types="vite/client" />

/** Build-time switches (set in Netlify → Site configuration → Environment variables, or a local `.env`). */
interface ImportMetaEnv {
  /** `coming-soon`: every `/:lang` page shows the coming-soon page. Anything else (or unset): the full site. */
  readonly VITE_SITE_MODE?: string
  /** ISO 8601 opening time the countdown runs to, with its offset. Default: 2026-12-22T00:00:00+07:00. */
  readonly VITE_EVENT_START?: string
  /** ISO 8601 time the event is over (exclusive). Default: 2026-12-24T00:00:00+07:00. */
  readonly VITE_EVENT_END?: string
  /** Where the "notify me" form posts (url-encoded). Default: `/__forms.html` (Netlify Forms). */
  readonly VITE_NOTIFY_ENDPOINT?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

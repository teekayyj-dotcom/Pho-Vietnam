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
  /** Bunny Stream library ID (public). */
  readonly VITE_BUNNY_LIBRARY_ID?: string
  /** Bunny Stream CDN hostname, e.g. `vz-xxxxxxxx-xxx.b-cdn.net` (public). Never put the API key in a VITE_ var. */
  readonly VITE_BUNNY_CDN_HOSTNAME?: string
  /** Public base URL for hosted images (Cloudflare R2), no trailing slash. Default: the bucket's r2.dev URL. */
  readonly VITE_IMAGE_BASE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** hls.js ships no types for its light build; it is the same API as the full build. */
declare module 'hls.js/light' {
  export * from 'hls.js'
  export { default } from 'hls.js'
}

/**
 * Coming-soon configuration (architecture §4.1). Everything can be overridden at build time through
 * `VITE_*` variables (see `src/vite-env.d.ts`), so the date or the mode changes without a code edit.
 */

/** Pre-launch mode: `/:lang` redirects to `/:lang/coming-soon` and the full site stays hidden. */
export const COMING_SOON_MODE = import.meta.env.VITE_SITE_MODE === 'coming-soon'

/** The event's time zone: dates on the page and in the calendar file are Bangkok dates. */
export const EVENT_TIME_ZONE = 'Asia/Bangkok'

function parseTime(value: string | undefined, fallback: string): number {
  const ms = Date.parse(value ?? '')
  return Number.isFinite(ms) ? ms : Date.parse(fallback)
}

/**
 * PHỞ Việt Nam: A Heritage Journey, Bangkok 22–23/12/2026 (architecture §8.1).
 * The opening hour is not confirmed yet, so the countdown runs to midnight Bangkok time on the 22nd.
 */
export const EVENT = {
  start: parseTime(import.meta.env.VITE_EVENT_START, '2026-12-22T00:00:00+07:00'),
  /** Exclusive: the first moment after the event. */
  end: parseTime(import.meta.env.VITE_EVENT_END, '2026-12-24T00:00:00+07:00'),
} as const

/**
 * Netlify Forms: the static skeleton `public/__forms.html` registers the form at deploy time, and AJAX
 * posts go to that static path (the SPA fallback never intercepts it). Form detection must be switched on
 * in the Netlify UI. Any other host needs its own endpoint that accepts the same url-encoded fields.
 */
export const NOTIFY_FORM_NAME = 'notify'
export const NOTIFY_ENDPOINT = import.meta.env.VITE_NOTIFY_ENDPOINT || '/__forms.html'

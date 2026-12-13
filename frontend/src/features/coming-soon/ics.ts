/**
 * A one-event iCalendar file (RFC 5545) for "Add to calendar": an all-day event, so it shows on the right
 * days in every time zone, with no account or third-party service involved.
 */
import { EVENT_TIME_ZONE } from './config'

export interface CalendarEvent {
  uid: string
  /** Inclusive start and exclusive end, as instants; converted to Bangkok calendar dates. */
  start: number
  end: number
  title: string
  description: string
  location: string
  url: string
}

/** `20261222` for the Bangkok calendar date of an instant. */
function icsDate(ms: number): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: EVENT_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(ms)
    .replaceAll('-', '')
}

/** `20261223` → `20261224` (pure calendar arithmetic, no time zone involved). */
function nextDay(yyyymmdd: string): string {
  const y = Number(yyyymmdd.slice(0, 4))
  const m = Number(yyyymmdd.slice(4, 6))
  const d = Number(yyyymmdd.slice(6, 8))
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10).replaceAll('-', '')
}

/** `20261213T101500Z` */
function icsStamp(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

/** TEXT escaping (RFC 5545 §3.3.11). */
function escapeText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1')
}

const encoder = new TextEncoder()

/** Fold lines longer than 75 octets (UTF-8), never inside a character (RFC 5545 §3.1). */
function fold(line: string): string {
  const out: string[] = []
  let current = ''
  let octets = 0
  for (const ch of line) {
    const size = encoder.encode(ch).length
    // The first line may hold 75 octets; continuation lines start with a space, so 74.
    if (octets + size > (out.length === 0 ? 75 : 74)) {
      out.push(current)
      current = ''
      octets = 0
    }
    current += ch
    octets += size
  }
  out.push(current)
  return out.join('\r\n ')
}

export function buildIcs(event: CalendarEvent, now = Date.now()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PHO Viet Nam//A Heritage Journey//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.uid}`,
    `DTSTAMP:${icsStamp(now)}`,
    `DTSTART;VALUE=DATE:${icsDate(event.start)}`,
    // DTEND of an all-day event is exclusive: the day after the last day the event touches.
    `DTEND;VALUE=DATE:${nextDay(icsDate(event.end - 1))}`,
    `SUMMARY:${escapeText(event.title)}`,
    `DESCRIPTION:${escapeText(event.description)}`,
    `LOCATION:${escapeText(event.location)}`,
    `URL:${event.url}`,
    'TRANSP:TRANSPARENT',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}

/** Hand the file to the browser: phones open it in their calendar app, desktops download it. */
export function downloadIcs(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

/**
 * Text helpers that are safe for Vietnamese (stacked diacritics) and Thai (no spaces between words,
 * combining marks that must stay on their base consonant). See docs/architecture.md §7.3.
 */

export interface TextSegment {
  /** The segment text (a word, or whitespace / punctuation). */
  text: string
  /** True for real words; false for whitespace and punctuation runs. */
  isWord: boolean
}

const THAI_RE = /[\u0E00-\u0E7F]/u

/** True when the string contains Thai script. */
export function hasThai(text: string): boolean {
  return THAI_RE.test(text)
}

const segmenters = new Map<string, Intl.Segmenter>()

function getSegmenter(lang: string): Intl.Segmenter | null {
  if (typeof Intl === 'undefined' || typeof Intl.Segmenter !== 'function') return null
  let s = segmenters.get(lang)
  if (!s) {
    s = new Intl.Segmenter(lang, { granularity: 'word' })
    segmenters.set(lang, s)
  }
  return s
}

/**
 * Split text into word segments with `Intl.Segmenter` (falls back to whitespace splitting, which is
 * correct for Latin/Vietnamese). Thai is never split into characters: grapheme clusters stay intact.
 * Joining every segment's `text` reproduces the input exactly.
 */
export function segmentWords(text: string, lang: string): TextSegment[] {
  const normalized = text.normalize('NFC')
  const segmenter = getSegmenter(lang)
  if (segmenter) {
    const out: TextSegment[] = []
    for (const s of segmenter.segment(normalized)) {
      const isWord = Boolean(s.isWordLike)
      const prev = out[out.length - 1]
      // Glue punctuation to the preceding word so "rice," animates as one piece.
      if (!isWord && prev?.isWord && /^[^\s]+$/u.test(s.segment)) {
        prev.text += s.segment
        continue
      }
      out.push({ text: s.segment, isWord })
    }
    return out
  }
  return normalized
    .split(/(\s+)/u)
    .filter(Boolean)
    .map((t) => ({ text: t, isWord: !/^\s+$/u.test(t) }))
}

/** Zero-width space: used as an invisible word delimiter for GSAP SplitText on Thai text. */
export const ZWSP = '\u200B'

/** Insert ZWSP between Thai words so GSAP SplitText can split by words without breaking marks. */
export function delimitThaiWords(text: string, lang = 'th'): string {
  if (!hasThai(text)) return text
  return segmentWords(text, lang)
    .map((s) => s.text)
    .join(ZWSP)
}

export interface LangRun {
  text: string
  /** Set for runs wrapped in `<vi>…</vi>` in the locale string. */
  lang?: 'vi'
}

/**
 * Parse the tiny inline markup used in locale strings: `<vi>Phở Nam Định</vi>` marks a Vietnamese
 * name inside English or Thai text so it can get `lang="vi"`. Same tag `<Trans components={{ vi }}>` uses.
 */
export function parseLangRuns(text: string): LangRun[] {
  const runs: LangRun[] = []
  const re = /<vi>(.*?)<\/vi>/gu
  let last = 0
  for (const m of text.matchAll(re)) {
    if (m.index > last) runs.push({ text: text.slice(last, m.index) })
    runs.push({ text: m[1], lang: 'vi' })
    last = m.index + m[0].length
  }
  if (last < text.length) runs.push({ text: text.slice(last) })
  return runs
}

/** Remove the inline `<vi>` markup (for aria-label, document.title, meta tags). */
export function stripLangTags(text: string): string {
  return text.replace(/<\/?vi>/gu, '')
}

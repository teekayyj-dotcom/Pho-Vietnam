#!/usr/bin/env node
/**
 * Content guardrails (docs/architecture.md §9.4, docs/content-brief.md §4). Run: `npm run check:content`.
 *
 * Scans every string value in
 *   - src/i18n/locales/{en,th,vi}.json                (UI strings)
 *   - src/content/**\/*.json                           (editorial text, incl. alt text; may not exist yet)
 *   - index.html                                       (title / meta)
 *   - asset file names under src/assets and public
 * for banned terms (smoke, bamboo, UNESCO claims, territorial terms), and checks
 *   - key parity across en / th / vi (UI files, and each content namespace file),
 *   - non-empty strings, Unicode NFC,
 *   - asset review metadata in content JSON (Bangkok imagery, `final` assets),
 *   - no font files anywhere under frontend/ (outside node_modules): fonts ship only from Fontsource packages
 *     (docs/architecture.md §5.3, docs/implementation-plan.md Phase 0), so the MTD fonts and the broken
 *     Great Vibes v1.001 can never ship.
 * Every input is optional: on a repo with no locale/content files yet, the check passes.
 *
 * Exits 1 with "file:key: rule — matched text" lines on any violation.
 * `node scripts/check-content.mjs --self-test` verifies the rules against planted strings.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const LANGS = ['en', 'th', 'vi']
const REF = 'en'

// Unicode-aware word boundaries: not preceded / followed by a letter or combining mark.
const B = '(?<![\\p{L}\\p{M}])'
const E = '(?![\\p{L}\\p{M}])'

const RULES = [
  {
    id: 'no-smoke',
    hint: 'steam, never smoke (use steam / hơi nước / làn hơi / ไอน้ำ)',
    re: new RegExp(`${B}(smok(?:e|es|y|ed|ing|iness)|khói)${E}|ควัน`, 'giu'),
  },
  {
    id: 'no-bamboo',
    hint: 'no bamboo — only the proper noun "Trúc Bạch" is allowed',
    re: new RegExp(`${B}(bamboos?|cây tre|tre|trúc)${E}|ไผ่`, 'giu'),
    // The proper noun (any case) is allowed: "Phở cuốn Trúc Bạch".
    allowAt: (text, index) => /^trúc\s+bạch/iu.test(text.slice(index).normalize('NFC')),
  },
  {
    id: 'unesco',
    hint: 'no UNESCO claims — "UNESCO" only in heritage.unescoDossier (UI locale files)',
    re: /unesco|ยูเนสโก/giu,
    allowKeys: ['heritage.unescoDossier'],
    allowKeysIn: /^src\/i18n\/locales\//u,
  },
  {
    id: 'territory',
    hint: 'use Biển Đông / East Sea; never "South China Sea"',
    re: /south\s+china\s+sea|biển\s+nam\s+trung\s+hoa|ทะเลจีนใต้/giu,
  },
  {
    id: 'territory-names',
    hint: '"Paracel"/"Spratly" only in parentheses right after the Vietnamese name, e.g. "Hoàng Sa (Paracel Islands)"',
    re: /paracels?|spratlys?/giu,
    allowAt: (text, index) => /(Hoàng Sa|Trường Sa)[^()]{0,40}\(\s*$/u.test(text.slice(0, index)),
  },
]

/** @typedef {{ file: string, key: string, rule: string, message: string }} Violation */

/** Run the term rules over one string. */
function checkTerms(text, { file, key }) {
  /** @type {Violation[]} */
  const out = []
  const nfc = text.normalize('NFC')
  for (const rule of RULES) {
    if (rule.allowKeys?.includes(key) && (!rule.allowKeysIn || rule.allowKeysIn.test(file))) continue
    rule.re.lastIndex = 0
    for (const m of nfc.matchAll(rule.re)) {
      if (rule.allowAt?.(nfc, m.index)) continue
      out.push({ file, key, rule: rule.id, message: `"${m[0]}" — ${rule.hint}` })
    }
  }
  return out
}

function checkString(text, where) {
  /** @type {Violation[]} */
  const out = []
  if (text.trim() === '') out.push({ ...where, rule: 'non-empty', message: 'empty string' })
  if (text !== text.normalize('NFC')) out.push({ ...where, rule: 'nfc', message: 'string is not Unicode NFC' })
  out.push(...checkTerms(text, where))
  return out
}

/** Flatten a JSON value into { "a.b.0.c": "string" } leaves (arrays use indices). */
function flatten(value, prefix = '', out = new Map()) {
  if (typeof value === 'string') out.set(prefix, value)
  else if (Array.isArray(value)) value.forEach((v, i) => flatten(v, prefix ? `${prefix}.${i}` : String(i), out))
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k, out)
  } else if (value !== null && value !== undefined) out.set(prefix, String(value))
  return out
}

function readJson(abs) {
  return JSON.parse(readFileSync(abs, 'utf8'))
}

function walk(dir, filter, out = [], skipDirs = new Set()) {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name)
    if (statSync(abs).isDirectory()) {
      if (!skipDirs.has(name)) walk(abs, filter, out, skipDirs)
    }
    else if (filter(abs)) out.push(abs)
  }
  return out
}

const FONT_RE = /\.(woff2?|ttf|otf|eot)$/iu
// Dependencies, build output and VCS metadata are not shipped sources.
const FONT_SKIP_DIRS = new Set(['node_modules', 'dist', '.git'])

const rel = (abs) => relative(ROOT, abs).split('\\').join('/')

/** Key parity: every language has exactly the reference language's keys. */
function checkParity(label, byLang) {
  /** @type {Violation[]} */
  const out = []
  const ref = byLang[REF]
  if (!ref) return out
  for (const lng of LANGS) {
    if (lng === REF) continue
    const other = byLang[lng]
    if (!other) {
      out.push({ file: label.replace('{lng}', lng), key: '*', rule: 'parity', message: `missing file (exists for ${REF})` })
      continue
    }
    for (const k of ref.keys.keys())
      if (!other.keys.has(k)) out.push({ file: other.file, key: k, rule: 'parity', message: `missing key (present in ${REF})` })
    for (const k of other.keys.keys())
      if (!ref.keys.has(k)) out.push({ file: other.file, key: k, rule: 'parity', message: `extra key (absent in ${REF})` })
  }
  return out
}

/** Asset review rule (architecture §9.4) for asset-like objects found in content JSON. */
function checkAssets(value, file, path = '') {
  /** @type {Violation[]} */
  const out = []
  if (Array.isArray(value)) value.forEach((v, i) => out.push(...checkAssets(v, file, `${path}.${i}`)))
  else if (value && typeof value === 'object') {
    const isAsset = typeof value.src === 'string' && typeof value.status === 'string'
    if (isAsset) {
      const key = path.replace(/^\./u, '') || '(root)'
      const review = value.review ?? {}
      const depictsBangkok = Array.isArray(value.depicts) && value.depicts.some((d) => /bangkok/iu.test(d))
      if (depictsBangkok && !(review.noReligiousRoyalSymbols === true && review.reviewer))
        out.push({ file, key, rule: 'asset-bangkok', message: 'depicts Bangkok: needs review.noReligiousRoyalSymbols + reviewer' })
      if (value.status === 'final' && !(review.noSmoke === true && review.noBamboo === true && review.reviewer))
        out.push({ file, key, rule: 'asset-review', message: 'final asset needs review.noSmoke, review.noBamboo and a reviewer' })
      out.push(...checkTerms(String(value.src), { file, key: `${key}.src` }))
    }
    for (const [k, v] of Object.entries(value)) out.push(...checkAssets(v, file, `${path}.${k}`))
  }
  return out
}

function run() {
  /** @type {Violation[]} */
  const violations = []
  let strings = 0

  // 1) UI locale files
  const uiDir = join(ROOT, 'src/i18n/locales')
  const ui = {}
  for (const lng of LANGS) {
    const abs = join(uiDir, `${lng}.json`)
    if (!existsSync(abs)) continue
    const keys = flatten(readJson(abs))
    ui[lng] = { file: rel(abs), keys }
    for (const [key, text] of keys) {
      strings++
      violations.push(...checkString(text, { file: rel(abs), key }))
    }
  }
  violations.push(...checkParity('src/i18n/locales/{lng}.json', ui))

  // 2) Editorial content: src/content/locales/{lng}/{ns}.json (parity per namespace) + any other content JSON
  const contentDir = join(ROOT, 'src/content')
  const contentFiles = walk(contentDir, (f) => f.endsWith('.json'))
  const namespaces = new Map() // ns -> { [lng]: { file, keys } }
  for (const abs of contentFiles) {
    const file = rel(abs)
    let data
    try {
      data = readJson(abs)
    } catch (e) {
      violations.push({ file, key: '*', rule: 'json', message: `invalid JSON: ${e.message}` })
      continue
    }
    const keys = flatten(data)
    for (const [key, text] of keys) {
      strings++
      violations.push(...checkString(text, { file, key }))
    }
    violations.push(...checkAssets(data, file))
    const m = /^src\/content\/locales\/([^/]+)\/(.+)\.json$/u.exec(file)
    if (m) {
      const [, lng, ns] = m
      if (!LANGS.includes(lng)) {
        violations.push({ file, key: '*', rule: 'parity', message: `unknown language folder "${lng}"` })
        continue
      }
      if (!namespaces.has(ns)) namespaces.set(ns, {})
      namespaces.get(ns)[lng] = { file, keys }
    }
  }
  for (const [ns, byLang] of namespaces) {
    if (!byLang[REF]) {
      const any = Object.values(byLang)[0]
      violations.push({ file: any.file, key: '*', rule: 'parity', message: `namespace "${ns}" has no ${REF} reference file` })
      continue
    }
    violations.push(...checkParity(`src/content/locales/{lng}/${ns}.json`, byLang))
  }

  // 3) index.html (title, meta) — visible text only, roughly: strip tags
  const indexHtml = join(ROOT, 'index.html')
  if (existsSync(indexHtml)) {
    const html = readFileSync(indexHtml, 'utf8')
    const attrs = [...html.matchAll(/(?:content|alt|title|aria-label)="([^"]*)"/gu)].map((m) => m[1])
    const text = html.replace(/<script[\s\S]*?<\/script>/gu, '').replace(/<[^>]+>/gu, ' ')
    for (const s of [text, ...attrs]) violations.push(...checkTerms(s, { file: 'index.html', key: '-' }))
  }

  // 4) Asset file names (the guardrails in docs/content-brief.md §4 apply to file names too)
  const assetFiles = [...walk(join(ROOT, 'src/assets'), () => true), ...walk(join(ROOT, 'public'), () => true)]
  for (const abs of assetFiles) {
    const name = basename(abs).replace(/[-_.]+/gu, ' ')
    violations.push(...checkTerms(name, { file: rel(abs), key: '(file name)' }))
  }

  // 5) Other source files that hold editorial strings (content/*.ts): term rules only
  for (const abs of walk(contentDir, (f) => /\.(ts|tsx)$/u.test(f))) {
    const src = readFileSync(abs, 'utf8')
    for (const m of src.matchAll(/(['"`])((?:\\.|(?!\1)[^\\])*)\1/gu)) {
      const line = src.slice(0, m.index).split('\n').length
      violations.push(...checkTerms(m[2], { file: rel(abs), key: `line ${line}` }))
    }
  }

  // 6) Font files: only Fontsource packages (in node_modules) may provide fonts.
  const fontFiles = walk(join(ROOT), (f) => FONT_RE.test(f), [], FONT_SKIP_DIRS)
  for (const abs of fontFiles)
    violations.push({ file: rel(abs), key: '(file)', rule: 'no-font-files', message: 'font file outside node_modules — use a Fontsource package' })

  return { violations, strings, contentFiles: contentFiles.length, namespaces: namespaces.size }
}

function selfTest() {
  const where = { file: 'self-test', key: 'x' }
  const mustFail = [
    'A wisp of smoke',
    'smoky broth',
    'hun khói',
    'ควันลอย',
    'bamboo shoots',
    'cây tre xanh',
    'lũy tre làng',
    'rừng trúc',
    'ต้นไผ่',
    'Phở is UNESCO heritage',
    'มรดกยูเนสโก',
    'the South China Sea',
    'Biển Nam Trung Hoa',
    'ทะเลจีนใต้',
    'the Paracel Islands',
  ]
  const mustPass = [
    'Phở cuốn Trúc Bạch',
    'phở cuốn trúc bạch',
    'warm steam rises',
    'làn hơi nước',
    'ไอน้ำ',
    'trên', // "tre" inside a word must not match
    'treo',
    'Hoàng Sa (Paracel Islands)',
    'Trường Sa (Spratly Islands)',
    'East Sea (Biển Đông)',
  ]
  let ok = true
  for (const s of mustFail) {
    if (checkTerms(s, where).length === 0) {
      ok = false
      console.error(`self-test: expected a violation for "${s}"`)
    }
  }
  for (const s of mustPass) {
    const v = checkTerms(s, where)
    if (v.length) {
      ok = false
      console.error(`self-test: unexpected violation for "${s}": ${v[0].message}`)
    }
  }
  const allowed = checkTerms('A dossier for UNESCO is being prepared.', {
    file: 'src/i18n/locales/en.json',
    key: 'heritage.unescoDossier',
  })
  const notAllowed = checkTerms('UNESCO', { file: 'src/content/locales/en/dishes.json', key: 'heritage.unescoDossier' })
  if (allowed.length || !notAllowed.length) {
    ok = false
    console.error('self-test: UNESCO allowKeys behaves incorrectly')
  }
  if (!FONT_RE.test('src/assets/fonts/GreatVibes-Regular.ttf') || FONT_RE.test('src/assets/logo.svg')) {
    ok = false
    console.error('self-test: font file pattern behaves incorrectly')
  }
  if (checkString('Pho\u031B', where).every((v) => v.rule !== 'nfc')) {
    ok = false
    console.error('self-test: NFD string not detected')
  }
  console.log(ok ? 'check:content self-test passed' : 'check:content self-test FAILED')
  process.exit(ok ? 0 : 1)
}

if (process.argv.includes('--self-test')) selfTest()

const { violations, strings, contentFiles, namespaces } = run()
if (violations.length) {
  for (const v of violations) console.error(`${v.file}:${v.key}: ${v.rule} — ${v.message}`)
  console.error(`\ncheck:content failed: ${violations.length} violation(s).`)
  process.exit(1)
}
console.log(
  `check:content passed — ${strings} strings, ${contentFiles} content file(s), ${namespaces} content namespace(s).`,
)

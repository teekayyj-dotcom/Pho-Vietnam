# Architecture — Phở Việt (English / Thai / Vietnamese)

A scroll-driven cultural travelogue about **phở dishes and the regions they come from** (9 dishes, see [content-brief.md](./content-brief.md)).
Its centrepiece is an **interactive map of Vietnam that always renders the Hoàng Sa and Trường Sa archipelagos as Vietnamese territory**, with warm-white steam drifting from one dish region to the next.
The UI is available in **English** (primary, as in the identity's tagline *A Heritage Journey*), **ภาษาไทย** and **Tiếng Việt**. The visitor chooses one on the first visit.

Inspired by FŪDO 風土 (see [reference-analysis.md](./reference-analysis.md)). We borrow ideas, not their code, photos or copy.

Related docs: [content-brief.md](./content-brief.md) · [content-flow.md](./content-flow.md) · [book-flow-research.md](./book-flow-research.md) · [map-learnings.md](./map-learnings.md) · [implementation-plan.md](./implementation-plan.md) · [cloner-assessment.md](./cloner-assessment.md) · [reference-analysis.md](./reference-analysis.md)

---

## 1. Overview

```mermaid
flowchart LR
  subgraph Browser
    Gate[Language gate<br/>en / th / vi] --> App
    App --> Router[react-router v7]
    Router --> Home[Home: journey page]
    Home --> Hero & Intro & Journey[Map journey<br/>pinned SVG map + chapters] & Outro
    Journey --> MapFeat[features/map<br/>d3-geo + SVG]
    Journey --> Content[content/<br/>dishes JSON]
    App --> I18n[react-i18next<br/>en / th / vi]
    App --> Motion[lib/gsap<br/>GSAP + ScrollTrigger + SplitText<br/>+ Lenis]
  end
  subgraph Build
    Raw[Province GeoJSON<br/>34 units, 2025] --> Mapshaper[mapshaper<br/>merge · simplify · clip] --> Topo[vn-34.topo.json<br/>archipelagos.topo.json]
  end
  Topo --> MapFeat
  subgraph Deploy
    Vite[vite build → dist/] --> Nginx[nginx:alpine container<br/>infra/]
  end
```

It is a static single-page app with no backend. All content is versioned JSON in the repo. The only runtime fetches are
code-split chunks, the TopoJSON files, images and video.

## 2. Tech stack and rationale

| Concern | Choice | Why |
|---|---|---|
| Build / dev | **Vite 8 + React 19.3 + TypeScript 7** (lint: oxlint) | Fast HMR and simple static output for nginx. We do not need SSR (no SEO-critical dynamic data; prerendering can be added later). |
| Styling | **Tailwind CSS v4** (`@tailwindcss/vite`, CSS-first `@theme`) | Tokens live in CSS variables, so per-language font switching becomes one variable override. Same utility vocabulary as the reference. |
| Components | **shadcn/ui** (CLI 4.24, `radix-nova` style, `components.json`) used as the *registry client* for **React Bits** (installed: SplitText, BlurText) and **21st.dev** (currently blocked: its registry returns 403 without an API key, see §7.2) | One CLI (`npx shadcn add …`) pulls source code into `src/components/*`. We own and edit the code; there is no runtime UI dependency lock-in. |
| 3D book | **three.js** (installed), lazy-loaded, used **only** for the closed book and the cover opening ([book-flow-research.md](./book-flow-research.md), option C). Every page with text is DOM | A real 3D object with light and shadow where it matters, while text stays real for i18n and accessibility |
| Motion | **GSAP 3.15** (`gsap`, `@gsap/react`, installed): ScrollTrigger, SplitText, DrawSVGPlugin, MorphSVGPlugin, Observer. Optionally **Lenis** for smooth scroll | Every GSAP plugin has been free since 3.13. ScrollTrigger `scrub` + pinning is exactly what the reference uses. `useGSAP` gives automatic cleanup in React. |
| i18n | **i18next + react-i18next** (+ `i18next-browser-languagedetector`) | Mature, supports namespaces/lazy loading and `<Trans>` for inline markup such as `lang="vi"` spans inside Thai text. |
| Map | **d3-geo + topojson-client**, rendered to **SVG** | Small (≈15 KB gz), and gives accessible and focusable DOM nodes per province, CSS/GSAP-animatable paths and crisp scaling. 34 provinces at about 3–5k vertices total is well within SVG's comfort zone. |
| Map data prep | **mapshaper** (build-time CLI) | Merge, simplify (`keep-shapes` so islets survive), clip and TopoJSON-encode in one command. |
| Fonts | **Fontsource** self-hosted (`@fontsource/*`) | No Google CDN at runtime, and `unicode-range` subsets mean Thai glyphs only download for Thai text. |
| Serving | **Docker multi-stage → nginx:stable-alpine** (`infra/`) | Static files, SPA fallback, immutable caching of hashed assets, `/healthz`. |

`motion` (Framer Motion) is in `package.json` because some 21st.dev components depend on it. The rule is in §7.

## 3. Folder structure

```
Pho-Thai/
├── frontend/                     # the product (Vite app)
│   ├── scripts/
│   │   ├── build-geo.sh          # source GeoJSON → TopoJSON (see §6.3); run manually, output committed
│   │   └── check-content.mjs     # guardrail lint: banned terms, key parity, NFC, asset review (§9.4)
│   ├── data/geo/raw/             # downloaded source GeoJSON (gitignored, re-fetchable)
│   ├── public/                   # favicon, og-image, robots.txt (non-hashed files only)
│   └── src/
│       ├── main.tsx, App.tsx     # providers + routes
│       ├── i18n/                 # index.ts (init, storage key), locales/{en,th,vi}.json (UI strings)
│       ├── content/              # editorial data: dishes.ts, locales/{en,th,vi}/dishes.json (long text)
│       ├── features/
│       │   ├── language-gate/    # first-visit chooser + header switcher
│       │   ├── map/              # VietnamMap, projection hooks, archipelagos, insets, tooltips
│       │   └── journey/          # scroll orchestration: chapter registry, transit counters
│       ├── sections/             # page sections: Hero, Intro, Chapter, Transit, Outro
│       ├── components/
│       │   ├── ui/               # shadcn primitives (button, sheet, dialog, tooltip…)
│       │   ├── reactbits/        # React Bits (SplitText, BlurText, …) — installed via shadcn CLI
│       │   └── 21st/             # 21st.dev components (none yet — registry needs API key, §7.2)
│       ├── lib/                  # utils.ts (cn), gsap.ts (plugin registration), motion.ts (reduced-motion helpers)
│       ├── hooks/                # useActiveChapter, useResizeObserver, useLang…
│       ├── styles/               # fonts.css, tokens (imported by index.css)
│       └── assets/
│           ├── geo/              # vn-34.topo.json, archipelagos.topo.json (imported with ?url → hashed)
│           ├── illustrations/    # line-art dish/region illustrations in the identity style (placeholders until final art lands)
│           └── textures/         # ribbon waves, landscape silhouettes, gradient overlays
├── docs/                         # this documentation (+ references/ identity exports, source/ identity .ai)
├── infra/                        # Dockerfile, nginx.conf, docker-compose.yml
└── tools/                        # third-party helpers, NOT part of the build
    ├── ai-website-cloner-template/   # pristine; see cloner-assessment.md
    ├── ui-ux-pro-max-skill/          # design-intelligence skill (search.py)
    └── fudo-study/                   # (optional, gitignored) throwaway reference clone
```

**Geo files: `src/assets/geo` + `?url` rather than `public/`.** Importing with `import topoUrl from '@/assets/geo/vn-34.topo.json?url'`
gives a content-hashed URL under `/assets/`, which the existing nginx rule caches as `immutable`, and Vite will not inline
it into JS. If you prefer `public/geo/`, version the filename (`vn-34.v1.topo.json`) and add a long-cache nginx rule for `/geo/`.

## 4. Frontend architecture

### 4.1 Routing

The current scaffold has a single catch-all route behind the gate. Target route table:

| Path | Element | Notes |
|---|---|---|
| `/` | `<LangRedirect>` | If a language is stored → `/<lang>`. Otherwise show the gate. |
| `/:lang` (`en`\|`th`\|`vi`) | `<HomePage>` | The whole journey: hero → intro → map journey (one chapter per dish) → outro |
| `/:lang/dish/:id` | `<DishPage>` (phase 5+) | Deep-linkable dish detail. The map's "explore" mode links here. |
| `/:lang/about` | `<AboutPage>` | Credits, data sources and licences (required attributions, see §6.2) |
| `/:lang/coming-soon` | `<ComingSoonPage>` (lazy chunk) | Teal-stage countdown to the event, "notify me" email form (Netlify Forms), share / copy link / add to calendar (.ics). No site header, own language switch. Phases follow the event clock: before → live (22–23/12) → after |
| `*` | 404 → `/:lang` | |

**Language in the URL (recommended).** Putting the language in the path (`/en`, `/th`, `/vi`) makes links shareable in the right language, enables
`hreflang`, and lets i18next detect from `path` first and then `localStorage`. The scaffold currently detects from `localStorage` only (key
`pho-thai.lang`). That works for v1, and the path prefix can be adopted in Phase 3 without touching components.

### 4.2 Page sections (home)

```
<SiteHeader>        logo (§8.3, teal-on-light variant) · dish index (sheet on mobile) · language switch (EN | TH | VI)
<HeroSection>       teal stage: gold logo → ribbon waves → line-art phở bowl, silky steam (§7.5) + event line
<BookSection>       three.js closed book (cover) → cover opens → DOM spread: greeting → page turn → bridge + map page → dive into the map (content-flow.md)
<JourneySection>    pinned <VietnamMap mode="journey"> as the stage; chapters scroll over it
   <Chapter id="pho-trang-kim"> … <Transit> (steam trail) … <Chapter id="pho-vit-quay-cao-bang"> … (north → south, §9.1)
   finale: the same map in mode="explore" (hover/focus/click any of the 34 provinces; dish provinces highlighted).
           Replaces the separate <ExploreSection>, removed 2026-12-12 because it duplicated the map.
<ChefSection> · <SevenFlavoursSection> · <BangkokSection>   (content-flow.md steps 6–10)
<OutroSection>      full-country frame incl. Hoàng Sa & Trường Sa, heritage note (§9.3), credits, data sources
```

### 4.3 Feature modules

| Module | Owns | Public API |
|---|---|---|
| `features/language-gate` | First-visit full-screen chooser, `LanguageSwitch` for the header, persistence | `<LanguageGate onChosen>`, `<LanguageSwitch>`, `chooseLanguage(lng)` (in `i18n/`) |
| `features/map` | Loading TopoJSON, projection/fit, rendering provinces + archipelagos + insets + pins, hover/focus/selection state, camera (zoom-to-region) | `<VietnamMap mode activeRegionId onSelect>`, `useMapCamera()`, `ARCHIPELAGOS` |
| `features/journey` | Chapter registry (dish order, anchors), ScrollTrigger orchestration, active dish → map camera, steam trail, transit counters | `<Journey>`, `useActiveChapter()` |
| `features/book` | three.js closed book + cover opening, handoff to the DOM spreads, page turns, the dive into the map page | `<BookSection>` |
| `features/steam` | Silky steam primitives: ribbons, wisps, dewdrops, washes (§7.5) | `<SteamRibbons>`, `<Wisp>`, `<Dewdrop>`, `<Wash>` |
| `content/` | Typed dish data + localized long-form text | `dishes`, `useDishText(id)` |

State stays local. A small React context (`JourneyContext`) shares `activeDishId` between the scroll orchestration and the map.
We do not need a global store.

## 5. Internationalisation (en / th / vi)

The identity's lockup is **English (tagline) with Vietnamese (PHỞ Việt Nam)**; the brief asks for **English as the primary language, with Thai and Vietnamese alongside it**. The site therefore supports **three languages: `en`, `th`, `vi`**.
This replaces the earlier vi/th-only plan. The current scaffold still has only `vi`/`th` and must be extended (see implementation plan, Phase 3).

### 5.1 First visit, persistence and switching

```mermaid
flowchart TD
  A[Visit /] --> B{pho-thai.lang in localStorage?}
  B -- yes --> C[redirect /en, /th or /vi]
  B -- no --> D[LanguageGate<br/>three options, each in its own script:<br/>'English' · 'ภาษาไทย' · 'Tiếng Việt']
  D -->|choose| E[chooseLanguage: localStorage.setItem + i18n.changeLanguage]
  E --> F[html lang=en|th|vi → font variables switch]
  F --> C
  C --> G[Header LanguageSwitch EN | TH | VI → same flow, keeps current chapter]
```

- The gate is a full-screen dialog (`role="dialog"`, `aria-modal`, focus trapped). It shows three options in lockup order: **English · ภาษาไทย · Tiếng Việt**. Each option is labelled
  in its own language and has its own `lang` attribute (`en`/`th`/`vi`), so it renders in the right font and screen readers use the right voice.
  `navigator.language` only **pre-highlights** an option (`vi*` → vi, `th*` → th, anything else → en), and the visitor still confirms.
- `supportedLngs: ['en','th','vi']`, **`fallbackLng: 'en'`** (the brand's primary language). The scaffold currently falls back to `vi`, so change it.
- Persistence: `localStorage['pho-thai.lang']` (already implemented). If storage is unavailable (private mode), the choice lasts for the session.
- Switching later: the header `LanguageSwitch` (shadcn `ToggleGroup`, `EN | TH | VI`) calls `chooseLanguage`. Then: (1) remember the active chapter id, (2) wait for `i18n.changeLanguage`,
  (3) `await document.fonts.ready`, (4) `ScrollTrigger.refresh()`, because text reflow changes section heights, (5) scroll back to the
  remembered chapter. Without step 4, pinned sections drift after a language change.
- `i18n.on('languageChanged')` sets `<html lang>` (already in the scaffold) and should also set `document.title` and the meta description.

### 5.2 Keys, namespaces and translation workflow

UI strings stay in `src/i18n/locales/{en,th,vi}.json` (the scaffold uses a single `translation` namespace, which is fine for UI). Long-form editorial
text lives in `src/content/locales/{en,th,vi}/dishes.json`. It is loaded lazily per language with `import()`.

```jsonc
// i18n/locales/en.json — UI only, nested by feature
{
  "gate":   { "title": "Choose your language", "continue": "Continue" },
  "nav":    { "chapters": "Chapters", "changeLanguage": "Change language" },
  "map":    { "title": "Map of Vietnam", "hoangSa": "Hoàng Sa Archipelago", "truongSa": "Trường Sa Archipelago",
              "bienDong": "East Sea (Biển Đông)", "insetHoangSa": "Hoàng Sa Archipelago (Đà Nẵng City)",
              "insetTruongSa": "Trường Sa Archipelago (Khánh Hòa Province)", "selectProvince": "Select {{name}}" },
  "journey":{ "transit": "{{from}} → {{to}} — the steam drifts south", "km": "km" },
  "topics": { "broth": "broth", "noodle": "noodles", "herbs": "herbs", "craft": "craft", "heritage": "heritage" },
  "heritage": { "nationalIch": "National intangible cultural heritage of Vietnam", "unescoDossier": "A dossier for UNESCO is being prepared." }
}
```

Rules:
- Keys are English camelCase and grouped by feature. Never build keys dynamically from user data. Use `t('dishes.' + id)` only for ids from the content registry.
- TypeScript key safety: `declare module 'i18next' { interface CustomTypeOptions { resources: { translation: typeof en } } }`. `en.json` is the reference shape.
- `npm run check:content` (see §9.4) fails if the three locale files have different key sets, if any string is empty or not NFC, or if any banned term appears.
- **Source language**: editorial content is written in **Vietnamese** (closest to the sources), then translated to **English** and **Thai** by native or fluent translators. UI microcopy can be authored in English first.
- **Proper nouns**: Vietnamese dish and place names keep their diacritics in *all three* languages: "Phở Nam Định", never "Pho Nam Dinh". Thai adds a Thai gloss: `เฝอนามดิ่ญ (Phở Nam Định)`.
  Inside English or Thai text, wrap Vietnamese names in `<span lang="vi">` via `<Trans components={{ vi: <span lang="vi" /> }}>`.
- All content strings must be **Unicode NFC** (precomposed). NFD text breaks char-splitting animations and can render detached diacritics.
- Bilingual mono-style labels, in the style of the reference (`history — 歴史`), become trilingual-aware: show the active language first, then the Vietnamese term, e.g. `broth — nước dùng` or `น้ำซุป — nước dùng`.
  The second half is decorative and gets `aria-hidden`.
- Territorial names in Thai and English are reviewed by a translator against the glossary (§9.4): Vietnamese name kept, **Biển Đông / East Sea**, never "South China Sea".
  The scaffold's Thai labels are `หมู่เกาะหว่างซา (Hoàng Sa)` / `หมู่เกาะเจื่องซา (Trường Sa)`.

### 5.3 Fonts by language

The designer supplied the identity's fonts on 2026-12-12 (`docs/source/fonts/`). They were audited the same day (coverage, licence and metrics, plus a rendered Vietnamese specimen).
The result decides which fonts the website may load and which stay inside artwork.

#### Font audit (2026-12-12)

| File(s) | Vietnamese | Licence / embedding | Verdict |
|---|---|---|---|
| `Montserrat-Regular/Medium/Bold.ttf` (v7.200) | complete (134/134 precomposed letters, `mark`/`mkmk` positioning) | SIL OFL, `fsType 0` (installable) | **Web font.** Load it from Fontsource, not from these files |
| `GreatVibes-Regular.otf` (v1.001, 2012) | **broken: 116 of 134 letters missing** (Ở, ệ, ả, ơ, ư, ạ …) | SIL OFL | **Do not use this file anywhere.** The Fontsource build (v1.103) is complete and was checked: use that |
| `MTD Brand Pro.otf`, `… Inline.otf`, `… Shade.otf` | complete, renders correctly | commercial (Lian Types), "Việt hoá by MTD", no licence text, `fsType 4` (preview & print, **no embedding**) | **Artwork only** (logo, print, images). Never a web font |
| `MTD Casanova Script EF Pro.otf` | complete; the dot below **ỵ** is tiny and nearly hidden at small sizes | commercial (Elsner+Flake), "Việt hoá by MTD", no licence text, `fsType 4` | **Artwork only** |

Further findings: no supplied font has Thai glyphs. In the MTD fonts the stacked marks (Ẳ, Ẫ, Ổ …) rise far above the declared ascent (Brand Pro ≈ 30%, Casanova ≈ 64% of the em),
so in tight leading they collide with the line above and Windows Office clips their tops; designers should set generous leading in artwork. The MTD fonts have no combining marks, so artwork text must be precomposed (NFC).
**The files in `docs/source/fonts/` must never be copied into `frontend/`** (MTD: licence; Great Vibes v1.001: broken).

#### Roles

| Role | `en` / `vi` | `th` | Notes |
|---|---|---|---|
| Display (dish names, big headings) | **Montserrat** 700 | Montserrat → **Noto Sans Thai** 700 | The big "PHỞ" is always the logo artwork, never live text |
| Body / UI | **Montserrat** 400, UI and labels 500 | Montserrat → **Noto Sans Thai** 400/500 | Thai falls through to Noto Sans Thai while Latin and Vietnamese names stay in Montserrat, so "Phở" never mixes fonts |
| Caps (kickers, dates, chapter labels, tagline-style lines) | **Montserrat** 500, uppercase, tracking 0.25–0.35em | Noto Sans Thai 500, no uppercase, no tracking | The identity's "A HERITAGE JOURNEY" looks like a serif that is **not in the supplied set**; ask the designer. `--font-caps` is its own variable so it can be swapped in one line |
| Script accents (short lines such as *Hành trình di sản*) | **Great Vibes** (Fontsource v1.103) 400, ≥ 28 px, one short line at a time | not used: Thai lines in this role use Noto Sans Thai 400 at a larger size | Never for body text, buttons or anything that must be read quickly |
| Small labels / numerals | Montserrat 500, `tabular-nums`, tracking 0.08em | Thai body font, no tracking | |
| Artwork only | MTD Brand Pro (+ Inline, Shade), MTD Casanova Script EF Pro | — | Appear on the site only as logo SVG or images (§8.3), never through `@font-face` |

Packages (self-hosted, `unicode-range` subsets): `@fontsource-variable/montserrat` (normal axis only; use weights 400/500/700), `@fontsource/great-vibes` (400, latin + vietnamese subsets),
`@fontsource-variable/noto-sans-thai`. Be Vietnam Pro, Playfair Display, Cormorant and Noto Serif Thai are **not used**.

Implementation with Tailwind v4 (utilities compile to `var(--font-*)`, so overriding the variable switches every utility):

```css
/* index.css */
@theme {
  --font-sans:    "Montserrat Variable", ui-sans-serif, system-ui, sans-serif;
  --font-display: "Montserrat Variable", ui-sans-serif, system-ui, sans-serif;   /* 700 */
  --font-caps:    "Montserrat Variable", ui-sans-serif, system-ui, sans-serif;   /* 500, uppercase, tracked */
  --font-script:  "Great Vibes", cursive;
}
:root:lang(th) {
  --font-sans:    "Montserrat Variable", "Noto Sans Thai Variable", sans-serif;
  --font-display: "Montserrat Variable", "Noto Sans Thai Variable", sans-serif;
  --font-caps:    "Montserrat Variable", "Noto Sans Thai Variable", sans-serif;
  --font-script:  "Noto Sans Thai Variable", sans-serif;
}
:lang(th) { line-height: 1.7; letter-spacing: 0 !important; text-transform: none !important; }   /* Thai: tall stacked marks, no tracking, no caps */
```

Typography rules:
- **Vietnamese**: body line-height ≥ 1.5. Montserrat's stacked marks rise above its ascent (up to 71 units per 1000 in Bold), so display headings need line-height ≥ 1.15, and SplitText line masks with `overflow:hidden` need `padding-block: 0.15em`.
  Uppercase caps lines (Ấ, Ẩ, Ỗ, Ở on capitals) need line-height ≥ 1.3. Great Vibes needs line-height ≥ 1.4 and must never sit inside an `overflow:hidden` mask.
- **Thai**: body line-height 1.6–1.8, no letter-spacing, no `uppercase`, no script font. Never split Thai by spaces or chars (see §7.3). Thai gets hierarchy from size, weight and colour.
- **English**: same families as Vietnamese, so a mixed line such as "Phở Nam Định — Nam Định-style phở" sets in one voice.
- Preload only Montserrat Variable normal (latin + vietnamese subsets). Everything else is `font-display: swap`. Thai files are fetched only when Thai glyphs render (`unicode-range`). Great Vibes loads only where a script line is on screen.
- All content strings are NFC (§5.2), which every font here needs.
- **Logo**: always the identity artwork through `<BrandLockup>` (§8.3), never re-typeset, not even with the MTD fonts.

## 6. Map architecture

### 6.1 Requirements

1. All **34 provincial-level units** (post-1 July 2025 structure).
2. **Hoàng Sa (Paracel) and Trường Sa (Spratly) are always drawn, labelled and treated as Vietnamese**: Hoàng Sa as part of
   **TP. Đà Nẵng** (đặc khu Hoàng Sa) and Trường Sa as part of **tỉnh Khánh Hòa** (đặc khu Trường Sa). They are never cropped out on any
   breakpoint. Where the frame cannot fit them at true position, they appear in **insets**, the convention used on Vietnamese
   national maps. Other offshore islands (Phú Quốc, Côn Đảo, Bạch Long Vĩ, Cồn Cỏ, Lý Sơn) must survive simplification too.
   Vietnamese regulations on map publication require national maps to show both archipelagos. Treat this as a hard acceptance criterion, not a style choice.
3. Dish → region mapping: each journey chapter is a dish with one province code (§9.1), a pin (dewdrop) and a steam-trail waypoint.
4. Scroll-driven "camera" (journey mode) **and** direct interaction (explore mode: hover/focus/click).
5. Accessible, mobile-friendly, fast (< 40 KB gz of geo data).

### 6.2 Data sources (researched 2026-12-08)

The 2025 reform: **Resolution 202/2025/QH15** merged 63 provincial units into **34** (28 provinces + 6 centrally-run cities:
Hà Nội, Hải Phòng, Huế, Đà Nẵng, TP. Hồ Chí Minh, Cần Thơ), **effective 1 July 2025**. District level was abolished (two-tier: province → commune/ward/special zone).
**Use the 34-province level.** Phở geography is province and city scale, and commune-level data (≈3,300 units) adds ~50 MB of source for no storytelling value.
Where a story is about a *former* province (Nam Định is now part of Ninh Bình, Quảng Nam part of Đà Nẵng, Tiền Giang part of Đồng Tháp, Hà Giang part of Tuyên Quang),
record that in the content's `formerProvinces` and say it in the copy ("Nam Định, nay thuộc tỉnh Ninh Bình").

| Source | Level / year | Hoàng Sa & Trường Sa | Licence | Verdict |
|---|---|---|---|---|
| **[thanglequoc/vietnamese-provinces-database](https://github.com/thanglequoc/vietnamese-provinces-database)** → `json/geojson/<code>_<slug>/<code>_<slug>.geojson` | 34 provinces (+ wards), official 2025 codes (`01` Hà Nội … `96` Cà Mau), fields `code, name, nameEn, codeName, areaKm2` | **Included**: Đà Nẵng's MultiPolygon reaches 112.74°E (Hoàng Sa), Khánh Hòa's reaches 117.83°E / 7.18°N (Trường Sa), and HCMC includes Côn Đảo | **MIT** (repo). Geometry is derived from the *Vietnam Administrative Units Reference Map* (NXB Tài nguyên Môi trường và Bản đồ Việt Nam) | **Primary source.** Verified by download: all 34 files, 7.8 MB total |
| [nguyenduy1133/Free-GIS-Data](https://github.com/nguyenduy1133/Free-GIS-Data) → `Vietnam Administrative Divisions (Post-2025)/Provinces.geojson` (+ `.shp`), plus a Pre-2025 63-province file "included_Paracel_SpratlyIslands" | 34 provinces, fields `Ma, TinhThanh, SapNhap (merged-from), Loai, Dtich_km2, DanSo_ng` | Included (in Đà Nẵng / Khánh Hòa), with denser island detail | **No licence file.** The README says "free of charge for public use", cite the repo | Useful for cross-checks and the `SapNhap` merger text. **Defects found**: feature `Ma=31` is mislabelled "Lạng Sơn" but is actually Đồng Tháp (bbox 105.2–106.8°E, 10.1–11.0°N), and **Côn Đảo is missing** from TP. HCM. Not recommended as primary |
| [HDX / OCHA COD-AB `cod-ab-vnm`](https://data.humdata.org/dataset/cod-ab-vnm) | Admin1 = 34, Admin2 = 3,317, Feb 2026. Source agency is the Vietnamese Department of Surveying, Mapping and GI | **Modelled as separate non-Vietnam units** `XPI "Paracel Islands"` / `XSI "Spratly Islands"` (adm0), with very coarse geometry (67 / 125 vertices) | CC BY-IGO | **Do not use for the islands.** Acceptable for cross-checking mainland boundaries |
| Natural Earth / world-atlas / most "world countries" TopoJSON | country level | Paracels and Spratlys are either omitted or attributed as disputed/other | Public domain | **Do not use.** The reference itself uses Natural Earth for Japan, which is the trap to avoid |
| AWS Terrain Tiles (Mapzen terrarium), [registry.opendata.aws/terrain-tiles](https://registry.opendata.aws/terrain-tiles/) | DEM raster | n/a | Open data, **attribution required** (SRTM, GMTED, ETOPO1 …) | Optional: precomputed contour lines for the reference-style topographic texture (Phase 6 stretch) |

Required attributions (put on `/about` and in the footer):
"Ranh giới hành chính: thanglequoc/vietnamese-provinces-database (MIT), dựa trên Bản đồ hành chính Việt Nam — NXB TN-MT & Bản đồ VN."
Add a terrain-tiles attribution if contours are used.

### 6.3 Data pipeline (build time)

```mermaid
flowchart LR
  A[34 × province GeoJSON<br/>thanglequoc, 7.8 MB] -->|curl| B[data/geo/raw/]
  B -->|mapshaper -merge-layers<br/>-each slug · -filter-fields<br/>-simplify 8% weighted keep-shapes · -clean| C[vn-34.topo.json<br/>~69 KB · ~26 KB gz]
  B -->|Đà Nẵng: -clip bbox HS<br/>Khánh Hòa: -clip bbox TS<br/>-simplify 30% keep-shapes| D[archipelagos.topo.json<br/>~16 KB · ~7 KB gz]
  C & D --> E[src/assets/geo/ → import ?url]
  E --> F[topojson.feature → d3.geoPath → SVG]
```

`frontend/scripts/build-geo.sh` (prototyped and verified on 2026-12-08 with mapshaper 0.8.21: 34/34 features, both archipelagos and Côn Đảo retained):

```bash
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
SRC=https://raw.githubusercontent.com/thanglequoc/vietnamese-provinces-database/master/json/geojson
RAW=data/geo/raw; OUT=src/assets/geo; mkdir -p "$RAW" "$OUT"
PROVS="01_ha_noi 04_cao_bang 08_tuyen_quang 11_dien_bien 12_lai_chau 14_son_la 15_lao_cai 19_thai_nguyen
20_lang_son 22_quang_ninh 24_bac_ninh 25_phu_tho 31_hai_phong 33_hung_yen 37_ninh_binh 38_thanh_hoa 40_nghe_an
42_ha_tinh 44_quang_tri 46_hue 48_da_nang 51_quang_ngai 52_gia_lai 56_khanh_hoa 66_dak_lak 68_lam_dong 75_dong_nai
79_ho_chi_minh 80_tay_ninh 82_dong_thap 86_vinh_long 91_an_giang 92_can_tho 96_ca_mau"
for p in $PROVS; do [ -f "$RAW/$p.geojson" ] || curl -fsSL -o "$RAW/$p.geojson" "$SRC/$p/$p.geojson"; done

# 1) all provinces (islands stay inside Đà Nẵng / Khánh Hòa geometries)
npx mapshaper -i "$RAW"/*.geojson combine-files \
  -merge-layers name=provinces \
  -each 'slug=codeName.replace(/_/g,"-")' \
  -filter-fields code,slug,name,nameEn \
  -simplify 8% weighted keep-shapes -clean \
  -o format=topojson quantization=1e5 id-field=code "$OUT/vn-34.topo.json"

# 2) higher-detail archipelago layer for insets / emphasis
npx mapshaper -i "$RAW/48_da_nang.geojson"   -clip bbox=110.8,15.5,113.2,17.4 -each 'id="hoang-sa",parent="48"'  -filter-fields id,parent -o "$RAW/hs.geojson"
npx mapshaper -i "$RAW/56_khanh_hoa.geojson" -clip bbox=111,6,118.5,12.5      -each 'id="truong-sa",parent="56"' -filter-fields id,parent -o "$RAW/ts.geojson"
npx mapshaper -i "$RAW/hs.geojson" "$RAW/ts.geojson" combine-files -merge-layers name=archipelagos \
  -simplify 30% keep-shapes -o format=topojson quantization=1e6 "$OUT/archipelagos.topo.json"
```

Post-processing notes:
- Normalise display names in **our** i18n content, not in the geo file. The source spells "Khánh Hoà" (old tone placement). Our copy uses "Khánh Hòa", and the label comes from `t('provinces.56')`, not from geometry properties.
- The TopoJSON `id` is the official province code. It is the join key to `Dish.provinceCode` in `content/dishes.ts`.
- Commit the outputs (they are small). Gitignore `data/geo/raw/`. Re-run the script only when the source changes.
- Add a unit test that decodes the TopoJSON and asserts: 34 features; Đà Nẵng bbox maxX > 112.5; Khánh Hòa bbox maxX > 117.5 and minY < 8; HCMC minY < 8.8 (Côn Đảo).

### 6.4 Projection and layout

- `d3.geoMercator()` fitted with `projection.fitExtent([[pad, pad], [w - pad, h - pad]], fitTarget)`. Distortion is negligible at 7–23°N.
- **Landscape and desktop (aspect ≥ 1)**: `fitTarget` = all provinces, including both archipelagos at their true positions (≈102–118°E × 7–23.4°N, roughly square).
  The East Sea is a visible part of the composition, labelled **Biển Đông**.
- **Portrait and mobile**: `fitTarget` = mainland only (filter out the clipped archipelago parts), so the S-shape fills the screen. The **archipelagos render in two inset frames**
  in the sea area to the right of the central and southern coast. Each inset has its own `geoMercator().fitExtent` on `archipelagos.topo.json`, a thin
  `teal-deep` hairline frame and a label ("Quần đảo Hoàng Sa (TP. Đà Nẵng)"). Insets are never optional: they are rendered whenever the archipelagos are outside the main frame.
- Islands at national scale are sub-pixel, so draw each archipelago's features with a **minimum visual size**: polygons plus a soft dot/halo marker at each island-group centroid, plus the label.
  On province hover or selection of Đà Nẵng or Khánh Hòa, the matching archipelago highlights together with the mainland part (same `data-code`).
- Recompute the projection with a `ResizeObserver` on the map container, memoised per `(width, height, layout)`, and generate `d` strings with `d3.geoPath(projection)`.

### 6.5 Rendering

```tsx
<svg viewBox={`0 0 ${w} ${h}`} role="group" aria-labelledby="map-title">
  <title id="map-title">{t('map.title')}</title>
  <defs> clipPath(country) · filters(glow) · pattern(steam/grain) </defs>
  <g className="sea" />                         {/* gradient rect, Biển Đông label */}
  <g className="contours" aria-hidden />        {/* optional precomputed topo lines, clipped to land */}
  <g className="camera" ref={cameraRef}>        {/* GSAP animates this transform */}
    <g className="provinces">{features.map(f => <path key={f.id} d={...} data-code={f.id} … />)}</g>
    <g className="archipelagos">…</g>           {/* emphasised island drawing + halos */}
    <g className="pins">…</g>                    {/* dish/place pins of active chapter */}
    <g className="labels">…</g>                  {/* province + archipelago labels, lang-aware font */}
  </g>
  <g className="insets">…</g>                    {/* portrait only; outside the camera group */}
</svg>
```

- Province strokes use `vector-effect: non-scaling-stroke`, so outlines stay hairline when the camera zooms.
- Styling is CSS-driven via data attributes (`[data-state=active]`, `[data-hover]`). GSAP only animates the camera transform, pin entrances and DrawSVG outline reveals.
- Labels are HTML-in-SVG `<text>` with `font-family: var(--font-sans)`, so they switch with the language. Thai labels use a separate key (`provinces.48` → "ดานัง (Đà Nẵng)").

### 6.6 Interaction and animation

| Mode | Input | Behaviour |
|---|---|---|
| **Journey** (pinned behind chapters) | scroll | Each chapter (dish) has a `provinceCode`. `useMapCamera` computes the union bounds via `path.bounds()` → `{k, x, y}`. A ScrollTrigger per chapter (`start: 'top center'`, `end: 'bottom center'`) tweens the camera proxy toward that chapter (`scrub: 0.7`, similar in feel to the reference). The active province gets a `sand-gold` wash (mask bleed-in), its dewdrop pin condenses, and the **steam trail** draws from the previous dish to this one (§7.5). On the Nam Định → Lái Thiêu transit and in the outro the camera frames Hoàng Sa and Trường Sa too. |
| **Explore** | pointer / touch / keyboard | Hover or focus → highlight + tooltip (shadcn `Tooltip`/`HoverCard`) with the province name and signature dish. Click / Enter → select → bottom `Sheet` on mobile, side panel on desktop, with the dish content (or "no featured dish yet" for other provinces) and a link to `/:lang/dish/:id`. Esc clears the selection. |
| Ambient | time | Slow wisps over the active region (≤ 2 filtered elements), slow ribbon-wave drift, an optional DrawSVG coastline reveal on first entry. Paused under reduced motion. |

HUD detail borrowed in concept: **transit counters** between chapters (the latitude rail was dropped on 2026-12-12) (km computed at build time with `d3.geoDistance(a, b) * 6371`, never typed by hand).

### 6.7 Accessibility and mobile

- Every province `<path>` has `role="button"`, `tabIndex` managed by a **roving tabindex**. The map is a single tab stop, arrow keys move between provinces in
  north→south order, and Enter selects. `aria-label` = localized name + signature dish. Archipelago parts have an explicit
  label: "Quần đảo Hoàng Sa, thuộc thành phố Đà Nẵng".
- The map is never the only path to content: the header chapter index and an always-present `<nav>` list of dishes are equivalent and keyboard-accessible.
- Visible focus ring (2px `teal-deep` outline plus halo) on paths and pins. Colour is never the only state indicator (stroke width and label also change).
- Touch: no hover dependency. Tap = select. Tooltip content moves into the bottom sheet. No custom pinch-zoom: use the journey camera, plus explicit "+/−/reset" buttons in explore mode.
- Use `svh`/`dvh` units for pinned stages, and set `ScrollTrigger.config({ ignoreMobileResize: true })` so mobile URL-bar resizes don't re-layout.

### 6.8 Map styling: identity colours, with steam drifting across

The map should feel like part of the identity (§8), not like a GIS layer. It stays crisp, interactive SVG on the light page.

| Layer | Treatment |
|---|---|
| Sea (Biển Đông) | `teal-wash` → `cream` radial gradient, plain (no turbulence). The label is set in `--font-caps` uppercase, `teal-deep` |
| Land | `sand-light` fill. Province borders are `ink/25` hairlines (`non-scaling-stroke`). The coastline is `teal-deep/70` |
| Dish provinces | Permanent soft `sand-gold` wash (30% alpha). Active: the wash rises to 60% via an animated mask, plus the dish's ngũ hành accent as a 1 px inner stroke |
| Archipelagos | Island polygons in `ink`, with a `teal-wash` halo and a dewdrop marker at each group centroid. Labels in all languages. On portrait, `teal-deep` hairline inset frames |
| Steam trail | `steam` ribbons with a faint `teal/40` underlay (otherwise white disappears on cream), drawn between dish anchors (§7.5), styled like the identity's ribbon waves |
| Pins | Dewdrops (§7.5). The active one has a ripple ring |

Rules: blur and mask effects are applied to **large static layers only** (sea, washes). Never put a filter on each of the 34 province paths, because filtered paths make hover and scroll janky.
Hover and focus states stay crisp (stroke width + wash opacity), so the map remains informative.

## 7. Animation system

### 7.1 Setup and conventions

- `src/lib/gsap.ts` is the **only** place that imports and registers plugins: `gsap.registerPlugin(ScrollTrigger, SplitText, DrawSVGPlugin, MorphSVGPlugin, Observer, useGSAP)`.
  It sets defaults (`ease: 'power2.out'`, `duration: 0.6`) and exports `gsap`/`ScrollTrigger`.
- Components animate only inside `useGSAP(() => { … }, { scope: rootRef, dependencies: [lang] })`. That gives automatic revert on unmount and re-runs on language change, which matters
  because SplitText must re-split new text.
- Responsive and accessibility branches go through `gsap.matchMedia()`:
  ```ts
  mm.add({ motion: '(prefers-reduced-motion: no-preference)', reduce: '(prefers-reduced-motion: reduce)', desktop: '(min-width: 1024px)' }, (ctx) => { … })
  ```
- ScrollTrigger hygiene: give each trigger an `id`; `invalidateOnRefresh: true` when values depend on layout; never ship `markers`; call `ScrollTrigger.refresh()` after
  `document.fonts.ready`, after images in pinned sections load, and after a language switch.
- **Smooth scroll**: Lenis (as on the reference), wired to the GSAP ticker: `lenis.on('scroll', ScrollTrigger.update); gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0)`.
  It is created only when motion is allowed and destroyed on unmount. It works with native `position: sticky`, unlike ScrollSmoother's transform wrapper.
- Pinning: prefer CSS `sticky` inside tall sections (the reference's approach, which is cheap and robust) plus ScrollTrigger `scrub` for progress. Use `pin: true` only when sticky cannot work.
- Heavy work stays lazy: the map module and any optional WebGL/canvas flourish are `React.lazy` chunks loaded on idle or first interaction, as the reference does with three.js.

### 7.2 Where shadcn, React Bits and 21st.dev fit (actual status)

| Source | Status in repo (2026-12-08) | Use for | Install | Rule |
|---|---|---|---|---|
| **shadcn/ui** (`components/ui/`) | CLI 4.24, style `radix-nova`. `button` installed | Primitives: Button, Sheet, Dialog (gate), Tooltip, HoverCard, ToggleGroup (EN/TH/VI), ScrollArea | `npx shadcn@latest add sheet dialog tooltip hover-card toggle-group scroll-area` | Theme through tokens (§8), not per-component overrides |
| **React Bits** (`components/reactbits/`) | `SplitText`, `BlurText` installed (TS + Tailwind) | Text reveals. Background candidates for steam and atmosphere (see §7.5) | `npx shadcn@latest add @react-bits/<Name>-TS-TW` (or the `https://reactbits.dev/r/<Name>-TS-TW` URL). Copy the command from the component page | Treat installed code as ours: adapt it to `lib/gsap.ts`, reduced motion and the Thai segmentation helper. Many backgrounds use WebGL (`ogl`/`three`), so check deps and lazy-load them |
| **21st.dev** (`components/21st/`) | **Not installed.** The registry now returns **HTTP 403 without an API key** | UI chrome if needed: toggle pills, chapter index sheet, cards | `npx shadcn@latest add "https://21st.dev/r/<author>/<component>?api_key=$API_KEY_21ST"` with a key from https://21st.dev/mcp. Alternatively copy the code by hand from the site | Keep the key in a shell env var or `.env.local`, **never** in `components.json` or git. Many components need `motion` (Framer, already in deps): **GSAP owns scroll and timeline choreography**, `motion` is only for self-contained hover/press/presence micro-interactions, and the two never animate the same element/property. The design does not depend on 21st.dev: shadcn primitives plus our own components cover everything |

### 7.3 Text animation with Vietnamese and Thai

- Vietnamese: NFC content; `SplitText` by `words`/`lines` (chars are OK for short titles). Add `padding-block` to masks for stacked diacritics.
- **Thai**: there are no spaces between words, and combining vowels and tone marks must stay attached to their base consonant. **Never split Thai by `chars`.** For word reveals,
  pre-segment with `new Intl.Segmenter('th', { granularity: 'word' })` into `<span>`s (a small `segmentWords(text, lang)` helper used by our SplitText wrapper),
  or animate by `lines` only. Test that the browser's line breaking still works (keep spans `display: inline-block` only around segmenter words).
- `aria-label` on the split container with the original string, and `aria-hidden` on the generated spans.

### 7.4 Reduced motion

With `prefers-reduced-motion: reduce`: no Lenis, no scrubbed camera flights (the map jumps to each chapter's view with a 150 ms opacity crossfade), no word-by-word reveals
(text is visible immediately), ambient drifts paused, counters show final values, and videos do not autoplay (poster + play button). Content and the map stay fully usable.

### 7.5 "Silky steam" motion system

The visual narrative is **flavour steam drifting through heritage regions** (*làn hơi hương vị đi qua các miền di sản*): rice → noodle ribbons → the broth pot (*nồi nước dùng*) → warm-white steam that flows across the
map from one dish region to the next. The motion should be **slow, continuous and silky**: refined, never flashy.

| Primitive | Build | Animation | Where |
|---|---|---|---|
| **Steam / noodle ribbons** (signature) | 3–7 long SVG cubic-Bézier paths, traced from the identity's ribbon waves and the ribbon in the PHỞ logo (Illustrator source). Stroke `steam` with a `linearGradient` that fades both ends, widths 1–6 px, `stroke-linecap: round`. On teal sections plain `steam`; on cream add a faint `teal/40` underlay | **DrawSVGPlugin**: `"0% 0%" → "0% 100%" → "100% 100%"` (draw in, travel, release) scrubbed by scroll (`scrub: 1`). **MorphSVGPlugin**: 2–3 shape keys per ribbon, slow time-based undulation (`sine.inOut`, 8–14 s, yoyo). Small `stagger` between strands, so they read as silk, not as one line | Hero (logo ribbon → ribbon waves → line-art bowl), chapter transitions, section dividers |
| **Map steam trail** | One ribbon bundle whose path is computed at runtime from projected dish anchors: `d3.line().curve(d3.curveBasis)` through the previous and next dish points, with control points offset perpendicular for a lazy S-curve | Drawn with DrawSVG on scrub during each transit. The trail "carries" the camera from region to region, and the previous trail fades to 15% instead of disappearing, so the journey accumulates | Journey map (§6.6) |
| **Wisps** (soft rising steam) | Blurred white ellipses/paths with an SVG filter: `feTurbulence type="fractalNoise" baseFrequency="0.008 0.02" numOctaves="2"` plus `feDisplacementMap scale="12–30"` | GSAP `attr` tween of `baseFrequency`/`scale` with a slow `y` rise and opacity fade (6–10 s loops). **Budget: ≤ 2 filtered elements on screen**, small bounding boxes. Off on low-end devices (`navigator.hardwareConcurrency <= 4`) and under reduced motion. Fallback: pre-painted transparent WebP steam sprites moved with CSS transforms | Above the broth pot, over the active dish region |
| **Dewdrops** (*giọt sương*) | Tiny SVG circles with a radial gradient, a highlight crescent and a soft shadow | "Condense" on activation (`scale 0 → 1`, `back.out(1.4)`, slight wobble), then a single ripple ring on select | Map pins, list bullets, the active chapter marker |
| **Gradient washes** | CSS/SVG gradients in the identity tones (`sand-gold`, `teal-wash`, the teal stage gradient) and the ribbon-wave layers | "Bleed in" via an animated radial `mask-image` (`mask-size` 0 → 140%), 1.2–2 s, `power1.out` | Chapter backgrounds, map region highlight |

**Five-elements framework (ngũ hành).** Ngũ hành is the organising motif. Each element maps to an ingredient or tool, a token colour and a motion quality. Every dish chapter declares a dominant element (§9),
which sets its accent colour and wash. Keep this as a quiet structural idea, not mystical decoration.

| Element | Phở motif | Token | Motion quality |
|---|---|---|---|
| Kim (metal) | copper pot, ladle | `gold`, `gold-deep` | steady circular motions (ladle stir loop) |
| Mộc (wood) | herbs, cinnamon bark (*no bamboo*) | `teal` | gentle growth (path draw upward) |
| Thủy (water) | broth, dewdrops | `teal-deep`, `teal-wash` | ripples, condense |
| Hỏa (fire) | hearth glow under the pot, ginger, chili | `plum` | warm pulse at low amplitude (never flames shooting up) |
| Thổ (earth) | rice grain, husk, noodles | `sand-gold`, `sand` | settling, ribbons unfurling |

**React Bits background candidates** (verify exact names, props and dependencies on reactbits.dev before installing): *Threads* (flowing lines, close to the noodle-ribbon look),
*Silk* (a silky WebGL shader. It is heavy, so use it in the hero only, recoloured to the teal stage gradient with a gold sheen, and lazy-load it), and *Noise* (a very subtle grain against gradient banding). They are optional. **The core motif is our own SVG ribbons**,
because we need art-directed paths that match the identity's ribbons.

Easing and timing conventions: reveals `power1.out`/`sine.out`, 1.2–2.0 s; ambient loops `sine.inOut`, 8–14 s; scroll scrubs `scrub: 1`; no `elastic` and no `bounce` except the dewdrop condense.
Under reduced motion, ribbons render fully drawn and static, wisps are hidden, dewdrops appear without animation and washes are shown at their final state.

## 8. Design system

### 8.1 Identity: "PHỞ Việt Nam: A Heritage Journey"

**Source of truth:** the client's identity file `docs/source/GUI LONG_PHO_NHAN DIEN sửa 12-11.ai`, exported to `docs/references/Assest/1x/`
(`Asset 35.png`: overview of every piece; `Asset 32–34.png`: the layers of the landscape poster, i.e. logo, ribbon wave and teal background).
It **replaces** the earlier watercolor moodboard (`theme-moodboard-01.jpg`) and its palette (paper, jade, broth, copper, terracotta), which are retired.

| Piece | Content |
|---|---|
| Event | **PHỞ Việt Nam: A Heritage Journey** · *Hành trình di sản* · **Bangkok, 22–23/12/2026** |
| Organisers | **Cục Ngoại vụ và Ngoại giao Văn hóa, Bộ Ngoại giao** (Department of External Affairs and Cultural Diplomacy, Ministry of Foreign Affairs of Viet Nam) and **Đại sứ quán nước CHXHCN Việt Nam tại Thái Lan** (Embassy of the S.R. of Vietnam in Thailand), each under the national emblem |
| Logo | Heavy geometric **PHỞ**. The mark on the ơ becomes a ribbon of noodle-steam strands. Script **Việt Nam** in pale gold with a teal outline crosses the base. Tracked serif capitals **A HERITAGE JOURNEY** beneath. The poster variant adds script **Hành trình di sản** above |
| Logo variants | (1) gold on a teal square, (2) gold on light, (3) teal on light, (4) a second teal-on-light version, (5) reduced mark: "Việt Nam" + ribbon + tagline |
| Applications | Landscape poster (teal radial gradient, tracked title line, gold logo, ribbon wave). Two roll-up standees, plum and teal (emblems and organisers, logo, date, ribbon waves, white line-art phở bowl). Landscape backdrop (sand-gold gradient, date on the left, large teal logo, line-art bowl on the right, teal and plum waves, a plum heritage-landscape silhouette along the bottom) |

**Concept for the site.** The brief still holds: refined, consistent, informative; **not flashy, not gloomy**; steam, never smoke. The site is **light-dominant**: cream/sand pages like the backdrop,
with full-bleed **teal stage sections** (hero, interludes, footer) like the poster and standees. Plum is an accent, used as a large background at most once (a standee-style section). Gold lives on teal:
the metallic logo and fine details.

### 8.2 Palette (sampled from the identity export, then extended for contrast)

Sampled from `Asset 35.png`. Tints and text tones marked *derived* were added for contrast. Contrast per WCAG 2.x against `cream` (#FBF5EA) and `teal-deep` (#0D535F).

| Token | Hex | From the identity | Use | On cream | On teal-deep |
|---|---|---|---|---|---|
| `cream` | `#FBF5EA` | lightest end of the backdrop gradient (*derived tint*) | page background | — | 8.0:1 |
| `sand-light` | `#F3E6CF` | backdrop, light end | cards, panels, map land | fill only | 7.0:1 |
| `sand` | `#E7C89F` | backdrop, lower gradient | washes, dividers | fill only | 5.4:1 |
| `sand-gold` | `#D5A559` | backdrop, upper gradient | active-region wash, gradients | fill only | 3.9:1 (large only) |
| `gold-pale` | `#F1E6C0` | "Việt Nam" script fill | text and lines on teal | fill only | 7.0:1 |
| `gold` | `#DDC681` | metallic logo gold | logo, accents and headings on teal/plum | fill only | 5.2:1 |
| `gold-deep` | `#8A6A1F` | *derived* | gold text and numerals on light | 4.7:1 | — |
| `teal-wash` | `#CFE5E2` | *derived tint* | sea tint, inactive highlights | fill only | — |
| `teal-glow` | `#0E8080` | centre of the poster's radial gradient | gradients only | — | — |
| `teal` | `#007D7F` | the PHỞ wordmark | brand colour, links on cream, primary buttons (`steam` text 4.9:1), large headings | 4.6:1 | — |
| `teal-deep` | `#0D535F` | logo square, gradients | teal stage background, focus ring, links on `sand-light` | 8.0:1 | — |
| `teal-night` | `#104C59` | poster gradient edge | gradient edges, footer | 8.8:1 | — |
| `ink` | `#0B3540` | *derived* from teal-night | **primary text** | 12.1:1 | — |
| `ink-soft` | `#3D5E63` | *derived* | secondary text, captions | 6.5:1 | — |
| `plum` | `#A32355` | standee background | accent, Hỏa, secondary buttons (`steam` text 7.1:1), active markers | 6.6:1 | — |
| `plum-deep` | `#7E204D` | backdrop landscape silhouette | hover states, silhouettes | 8.8:1 | — |
| `steam` | `#FFFDF8` | white line art and ribbon threads | line art, ribbons, text on teal/plum | — | 8.5:1 |

Gradients (as `@theme` custom properties):
- `--gradient-stage`: `radial-gradient(ellipse at 50% 45%, teal-glow, teal-deep 55%, teal-night)`, the poster background.
- `--gradient-sand`: `linear-gradient(180deg, sand-gold, sand 55%, cream)`, the backdrop background.
- `--gradient-gold`: `linear-gradient(180deg, gold-pale, gold)`, decorative strokes and large numerals on teal only.

Rules: body text on light is always `ink` or `ink-soft`; on teal stage sections it is `steam` or `gold-pale`. Light tones (`sand`, `sand-gold`, `gold`, `gold-pale`, `teal-wash`) are **never text on light**.
`teal` text is fine on `cream` (4.6:1) but not on `sand-light` (4.0:1), where links use `teal-deep`. Primary buttons are `teal` with `steam` text, secondary buttons `plum` with `steam` text.
These go into `@theme` as `--color-*`, and the shadcn semantic variables map onto them: `--background: cream`, `--foreground: ink`, `--card: sand-light`, `--primary: teal`, `--primary-foreground: steam`,
`--secondary: plum`, `--secondary-foreground: steam`, `--accent: teal-wash`, `--ring: teal-deep`, `--muted-foreground: ink-soft`.
Teal stage sections use a `.stage` class that remaps `--background`/`--foreground` locally (`teal-deep`/`steam`). This is not a dark mode: v1 has one theme.

### 8.3 Logo

- **Never re-typeset the logo.** Use the artwork through one component, `<BrandLockup variant="gold | teal | mark">`, so the files can change in one place.
- Placement: `gold` (gold on teal) in the hero and teal stage sections; `teal` (teal on light) in the header on cream; `mark` (the reduced "Việt Nam" mark) at small sizes. Favicon: the gold-on-teal square.
- Files: the designer must supply **SVG** for every variant. Until then, `Asset 32.png` (gold, with "Hành trình di sản", transparent background) serves the hero only.
- Clear space and minimum size are not in the file yet: ask the designer. Provisional: clear space ≥ the height of the "A HERITAGE JOURNEY" line on every side, full lockup ≥ 120 px wide, smaller than that use `mark`.
- The **organiser block** (emblem + names, as on the standees) belongs in the footer and the about page. Use only client-supplied emblem files, unaltered.

### 8.4 Imagery, texture and type scale

- **Illustration style**: vector, matching the identity. White fine line art (as the phở bowl: herbs, noodles, chopsticks; one stroke weight, about 1–1.5 px at 1x) over gradients;
  layered **ribbon waves** (teal with a gold sheen and thin `steam` threads); low-contrast heritage-landscape silhouettes in `plum-deep`. One consistent hand across all dish illustrations.
  This replaces the hand-painted watercolor direction. No photo-realism mixed into the same frame.
- **Texture**: no paper texture. Optionally a very subtle grain (≤ 3% opacity) on large gradients to prevent banding.
- **Content guardrails for imagery** (enforced by review, see §9.4): steam only, never smoke; no bamboo; no religious or royal symbols when depicting Bangkok; no UNESCO logos or emblems.
  The identity's own landscape silhouette goes through the same asset review.
- Type scale (fluid `clamp`): hero logo artwork width `clamp(16rem, 60vw, 56rem)`; caps lines `--font-caps` 500 uppercase `clamp(0.8rem, 1vw, 1rem)` tracking 0.3em, line-height 1.3 (Latin and Vietnamese only);
  script accents `--font-script` `clamp(1.75rem, 3vw, 2.75rem)` line-height 1.4; chapter (dish) title Montserrat 700 `clamp(2.4rem, 6vw, 5rem)` line-height 1.15;
  body `clamp(1rem, 1.15vw, 1.0625rem)` Montserrat 400, line-height 1.65; labels `0.72–0.8rem` Montserrat 500 with 0.08em tracking (0 for Thai).
- Layout: generous margins, a 12-column grid with max text width `68ch`, info panels as `sand-light` cards with 1 px `ink/10` hairlines and **no heavy shadows** (at most a soft 24 px blur at 6% `ink`).
  Teal stage sections are full-bleed.

## 9. Content model

The main content is **phở dishes**: 9 dishes (on 2026-12-12 Phở hải sản Quảng Ninh, Phở Huế, Phở vịt quay Cao Bằng and Phở khô Pleiku were dropped, and Phở chay Lái Thiêu, Phở gà, Phở tái lăn and Phở xào were added). The full brief is in [content-brief.md](./content-brief.md). Each dish is one journey chapter, joined to the map by its **official
2025 province code**.

### 9.1 Dish → province mapping (post-1 July 2025, 34-unit scheme)

Verified 2026-12-08 against two independent datasets: the `SapNhap` (merged-from) field of nguyenduy1133/Free-GIS-Data and the 34 province codes in thanglequoc/vietnamese-provinces-database.
Journey order runs north → south.

| # | Dish (vi) | Locality | Province 2025 (code) | 2025 merger | Element | Status |
|---|---|---|---|---|---|---|
| 1 | **Phở Tráng Kìm** (hand-poured rice sheets, *tráng bánh tay*) | Tráng Kìm, former Quản Bạ district, former Hà Giang province | **Tuyên Quang (08)** | Tuyên Quang + Hà Giang | Thổ | confirmed. The exact post-2025 commune name is still to verify (district level abolished; Resolution 1684/NQ-UBTVQH15 reorganised Tuyên Quang's communes) |
| 2 | **Phở Hà Nội** | Hà Nội | **Hà Nội (01)** | unchanged | Kim | confirmed. National intangible cultural heritage |
| 3 | **Phở gà** | Hà Nội | **Hà Nội (01)** | unchanged | Thủy | added 2026-12-12. Text pending from the client |
| 4 | **Phở tái lăn** | Hà Nội | **Hà Nội (01)** | unchanged | Hỏa | added 2026-12-12 (photo `Photailan.jpg`). Not in the book: neutral text, pending from the client |
| 5 | **Phở xào** | Hà Nội | **Hà Nội (01)** | unchanged | Hỏa | added 2026-12-12 (photo `Phoxao.jpg`). Not in the book: neutral text, pending from the client |
| 6 | **Phở cuốn Trúc Bạch** | Ngũ Xã / Trúc Bạch area, Hà Nội | **Hà Nội (01)** | province unchanged. Ward names changed in the 2025 commune reform, so verify the current ward | Mộc | confirmed |
| 7 | **Phở Nam Định** | former Nam Định province | **Ninh Bình (37)** | Hà Nam + Ninh Bình + Nam Định | Thổ | confirmed. National intangible cultural heritage. Copy must say "Nam Định (now part of Ninh Bình province)" |
| 8 | **Phở chay Lái Thiêu** | phường Lái Thiêu (former Thuận An, Bình Dương), anchor ≈ [106.70, 10.91] | **TP. Hồ Chí Minh (79)** | TP. HCM + Bình Dương + Bà Rịa–Vũng Tàu; ward per Resolution 1685/NQ-UBTVQH15 | Mộc | added 2026-12-12. Copy must say "Lái Thiêu (formerly Bình Dương, now TP. Hồ Chí Minh)" |
| 9 | **Phở Sài Gòn** | TP. Hồ Chí Minh | **TP. Hồ Chí Minh (79)** | TP. HCM + Bình Dương + Bà Rịa–Vũng Tàu | Mộc | confirmed |

Dropped 2026-12-12 (client list): Phở vịt quay Cao Bằng (04), Phở khô Pleiku (Gia Lai 52).

Elements are proposals for art direction, so adjust them with the illustrator. Hà Nội (01) hosts five dishes and TP. Hồ Chí Minh (79) two. **Decided 2026-12-12:** they stay consecutive chapters, but chapters 2–6 hold the camera on Hà Nội and only switch the active pin and the panel content (no transit, no camera move); chapters 8–9 do the same on TP. Hồ Chí Minh. The cluster beats frame the dish anchors (not the whole province) with a deeper zoom cap; inside Hà Nội the anchors are symbolic, spread about 0.07° around the old quarter so the five pins read apart.

**Hoàng Sa and Trường Sa in the journey.** No dish sits on the archipelagos, but they must be part of the story's map, not just its legend. The **Nam Định → Lái Thiêu transit** (the long leg down the whole coast) pulls the camera back to a frame
that includes **Quần đảo Hoàng Sa (TP. Đà Nẵng)** and **Quần đảo Trường Sa (tỉnh Khánh Hòa)**, with the steam trail sweeping over the East Sea (Biển Đông). The **outro** frames the whole country, archipelagos included.

### 9.2 Types

```ts
// src/content/types.ts
export type Lang = 'en' | 'th' | 'vi'
export type Element = 'kim' | 'moc' | 'thuy' | 'hoa' | 'tho'          // ngũ hành
export type LonLat = [number, number]

export interface Dish {
  id: string                    // 'pho-nam-dinh'
  order: number                 // journey order, north → south
  provinceCode: string          // '37' — TopoJSON id (official 2025 code)
  locality: { formerProvince?: string; formerDistrict?: string; note?: string } // merger context
  anchor: LonLat                // pin position, steam-trail waypoint, transit distance
  element: Element              // accent colour + motif
  heritage?: 'national-ich'     // Phở Hà Nội, Phở Nam Định only — see guardrails
  tags: ('bo' | 'ga' | 'vit' | 'kho' | 'cuon' | 'trang-tay' | 'chay')[]
  assets: Asset[]
}

export interface Asset {
  id: string
  kind: 'illustration' | 'photo' | 'video' | 'texture'
  src: string
  status: 'placeholder' | 'commissioned' | 'final'
  credit: string                // artist / photographer, licence
  depicts?: string[]            // e.g. ['bangkok'] → triggers the review rule in §9.4
  review?: { noSmoke: boolean; noBamboo: boolean; noReligiousRoyalSymbols?: boolean; reviewer: string }
}
```

```jsonc
// src/content/locales/en/dishes.json  (th and vi mirror the same keys; the number comes from `order`)
{
  "pho-nam-dinh": {
    "name": "Phở Nam Định",
    "place": "<vi>Nam Định</vi>, now part of <vi>Ninh Bình</vi> province",
    "summary": "…",   // one-line lead (tooltips, cards)
    "story": "…",     // chapter panel paragraph, ~50–85 words; vi is the source, en/th translated
    "photoAlt": "…"   // plain text, no <vi> markup
  }
}
```

In en/th, Vietnamese names inside sentences are wrapped in `<vi>…</vi>` (`parseLangRuns` in `src/lib/text.ts` gives them `lang="vi"`).
Topic panels (broth / noodles / heritage) can be added later as extra keys. Phở gà's `story` is a neutral placeholder until the client sends text (content-flow §2, chapter 4).

### 9.3 Heritage statements (exact wording)

- Allowed: "Phở Hà Nội and Phở Nam Định are listed as **national intangible cultural heritage of Vietnam**" (source: *Nhân Dân*; cite the article and the ministry decision in `docs/content-sources.md`).
- Allowed: "A dossier for UNESCO is being prepared." (key `heritage.unescoDossier` only).
- **Never** say or imply that phở is UNESCO heritage, UNESCO-recognised or UNESCO-listed, in any language. Never use the heritage claim for other dishes.

### 9.4 Content guardrails (enforced)

| Rule | en | vi | th | Enforcement |
|---|---|---|---|---|
| Steam, never smoke | ban `smoke`, `smoky`, `smoked`, `smoking` | ban `khói` (incl. `hun khói`) | ban `ควัน` | lint (text, alt text) + image review |
| Preferred steam words | steam, vapour, aroma | hơi nước, làn hơi, hơi ấm | ไอน้ำ, ไอหอม, ไอร้อน | glossary |
| No bamboo | ban `bamboo` | ban `tre`, `cây tre`, `trúc` as whole words, **allowlisting the proper noun "Trúc Bạch"** | ban `ไผ่` | lint + image review |
| No UNESCO claims | `UNESCO` allowed only in allowlisted keys (`heritage.unescoDossier`) | same (`UNESCO`) | same (`UNESCO`, `ยูเนสโก`) | lint |
| Territorial terms | ban `South China Sea`, `Paracel`/`Spratly` unless right after the Vietnamese name in parentheses | ban `Biển Nam Trung Hoa` | ban `ทะเลจีนใต้` | lint + translator review |
| Bangkok imagery | no religious or royal symbols (temples, Buddha images, monks, royal portraits/emblems, Grand Palace) | | | asset metadata: any asset with `depicts` containing `bangkok` must have `review.noReligiousRoyalSymbols: true` plus a reviewer, or the check fails |

`frontend/scripts/check-content.mjs`, run by `npm run check:content` and included in `npm run check` and CI:

```js
// scans src/i18n/locales/*.json and src/content/**/*.json (all string values, incl. alt text) + index.html
const B = '(?<![\\p{L}\\p{M}])', E = '(?![\\p{L}\\p{M}])'           // Unicode-aware word boundaries
const rules = [
  { id: 'no-smoke',   re: new RegExp(`${B}(smok(e|y|ed|ing)|khói)${E}|ควัน`, 'iu') },
  { id: 'no-bamboo',  re: new RegExp(`${B}(bamboo|cây tre|tre|trúc)${E}|ไผ่`, 'iu'), allow: [/Trúc Bạch/u] },
  { id: 'unesco',     re: /unesco|ยูเนสโก/iu, allowKeys: ['heritage.unescoDossier'] },
  { id: 'territory',  re: /south china sea|biển nam trung hoa|ทะเลจีนใต้/iu },
]
// + key parity across en/th/vi, non-empty, NFC (s === s.normalize('NFC')), asset review rule (§ above)
// exit 1 with "file:key: rule — matched text" on any violation
```

The lint cannot see pixels, so every illustration or photo also goes through a **manual asset review** (checklist in the implementation plan) before its `status` can become `final`.

## 10. Performance

| Budget | Target |
|---|---|
| Initial JS (gz) | ≤ 180 KB (React + router + i18n ≈ 70, GSAP core + ScrollTrigger + SplitText ≈ 45, app ≈ 40). Map chunk (d3-geo + topojson-client + map code) lazy, ≈ 20 KB |
| Geo data | `vn-34.topo.json` ≈ 26 KB gz + `archipelagos.topo.json` ≈ 7 KB gz, fetched when the journey section approaches the viewport (`rootMargin: 100%`) |
| LCP | < 2.5 s on mid-tier mobile / 4G. The hero's first paint is the stage gradient + logo + SVG ribbons; the line-art illustration loads as an enhancement. Preload one font file |
| Identity assets | Logo SVG ≤ 30 KB per variant; line-art illustrations as SVG ≤ 25 KB each (or WebP ≤ 100 KB); ribbon-wave and landscape layers ≤ 80 KB each (SVG or WebP/AVIF); SVG ribbons inline ≤ 15 KB total |
| CLS | < 0.05: fixed aspect boxes for media, `font-display: swap` with metric-compatible fallbacks (`size-adjust` if needed) |
| INP | < 200 ms: path hover is CSS only, the projection is computed once per resize, no React re-render per scroll frame (GSAP writes styles directly) |

Images: AVIF/WebP with `srcset` (consider `vite-imagetools`), `loading="lazy"`, `decoding="async"`, `fetchpriority="high"` only on the first visible image.
Video: `muted playsinline loop preload="none"` + poster, played and paused by IntersectionObserver (as on the reference). Pause all render loops when `document.hidden`.

## 11. Deployment

**Pre-launch mode.** Build with `VITE_SITE_MODE=coming-soon` (Netlify → Site configuration → Environment variables) and every `/:lang` page lands on
`/:lang/coming-soon`; remove the variable and redeploy to launch. `VITE_EVENT_START` / `VITE_EVENT_END` (ISO 8601 with offset) override the event clock
(default 22/12/2026 00:00 → 24/12/2026 00:00, Asia/Bangkok, until the opening hour is confirmed). Types: `src/vite-env.d.ts`.

**"Notify me" form.** Netlify Forms: `public/__forms.html` is the static skeleton Netlify parses at deploy time (React-rendered forms are invisible to it),
and the page posts url-encoded fields (`form-name`, `email`, `lang`, honeypot `bot-field`) to that static path, which the SPA fallback never intercepts.
**Form detection must be enabled** in the Netlify UI (Forms), and the submission list belongs to whoever owns the Netlify site. The Docker/nginx image has no
form handler: there, set `VITE_NOTIFY_ENDPOINT` to an endpoint that accepts the same fields, or the form shows its error message. `vite dev` simulates success.

`infra/` (already scaffolded) builds from the repo root:

```bash
docker build -f infra/Dockerfile -t pho-thai-frontend .
docker compose -f infra/docker-compose.yml up --build      # http://localhost:8080
```

- Stage 1 `node:24-alpine`: `npm ci && npm run build` (runs `tsc -b && vite build`). Stage 2 `nginx:stable-alpine` serves `dist/`.
- nginx: SPA fallback `try_files $uri $uri/ /index.html`, `/assets/` immutable 1-year cache (covers the hashed TopoJSON), `index.html` no-cache, gzip incl. `application/json`, `/healthz`.
- Recommended additions: precompressed assets (`gzip_static on;` plus a Vite compression plugin), a CSP (`default-src 'self'; img-src 'self' data:; media-src 'self'; font-src 'self'; style-src 'self' 'unsafe-inline'`),
  and `Permissions-Policy`. If language-prefixed routes are adopted, they need no server change thanks to the SPA fallback.
- `tools/` must never enter the image. Docker build context is the repo root, so keep a root `.dockerignore` that excludes `tools/`, `docs/`, `**/node_modules`, `frontend/data/geo/raw`.

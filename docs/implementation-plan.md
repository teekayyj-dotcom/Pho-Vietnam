# Implementation plan

Phased plan for the Phở Việt site (en / th / vi; content brief in [content-brief.md](./content-brief.md)). Each phase has tasks, deliverables and **acceptance criteria (AC)** that are checked before the
next phase starts. Architecture decisions are in [architecture.md](./architecture.md), the reference study is in
[reference-analysis.md](./reference-analysis.md), and the cloner verdict is in [cloner-assessment.md](./cloner-assessment.md).

```mermaid
gantt
  dateFormat  X
  axisFormat  %s
  section Foundation
  P0 Setup                 :p0, 0, 2
  P1 Reference study/clone :p1, after p0, 3
  P2 Design system         :p2, after p0, 4
  P2b Illustration/assets  :p2b, after p0, 20
  section Core
  P3 Language gate + i18n  :p3, after p2, 3
  P4 Map                   :p4, after p2, 6
  P5 Content sections      :p5, after p3, 6
  section Finish
  P6 Animation polish      :p6, after p4, 5
  P7 QA / a11y / perf      :p7, after p6, 3
  P8 Deploy                :p8, after p7, 1
```
(Units are relative working days for one developer. P1 runs in parallel with P2, P4 runs in parallel with P3 and P5, and P2b, which depends on the illustrator, runs alongside everything with placeholders.)

---

## Phase 0: Project setup

**Done 2026-12-12** in this repo (Pho-thai-v2). Verified: `make check` (oxlint, `tsc -b`, `check:content`, `vite build`) passes; `make docker-build` builds; the container answers `/healthz` → `ok`, serves `/` and client routes (SPA fallback) with the CSP and `Cache-Control: no-cache` on HTML.

- [x] Vite 8 + React 19.3 + TS 7 + oxlint, Tailwind v4.3 (`@tailwindcss/vite`), `@/` alias, shadcn `components.json` (`radix-nova`), `src/lib/utils.ts` (`cn`).
- [x] `src/index.css`: identity tokens (§8.2), gradients, fonts and the Thai rules (§5.3), `--ease-silk`, z-layers, shadcn semantic variables, `.stage`, SplitText mask padding.
- [x] Deps: gsap 3.15 + @gsap/react, three 0.187, i18next + react-i18next + language detector, react-router-dom 7, d3-geo, d3-shape, topojson-client, lenis, motion 15, Fontsource (Montserrat Variable, Great Vibes latin + vietnamese, Noto Sans Thai Variable), clsx, tailwind-merge, cva, lucide-react. Dev: mapshaper and the d3/topojson/geojson types.
- [x] `src/lib/gsap.ts`, `motion.ts`, `text.ts`; React Bits `SplitText` and `BlurText` (BlurText fixed for Thai word segmentation and reduced motion).
- [x] Scripts: `typecheck`, `geo` (`scripts/build-geo.sh`, not run yet: Phase 4), `check:content` (with `--self-test`; also fails on any font file inside `frontend/`), `check`.
- [x] `infra/` Dockerfile, nginx (CSP, Permissions-Policy, X-Frame-Options, `gzip_static`, single `Cache-Control` on assets), compose (8080). Root `.gitignore` (incl. `docs/source/fonts/`) and `.dockerignore`.
- [x] Makefile: `help` (default), `install`, `dev` (port 5173), `build`, `preview`, `lint`, `typecheck`, `check-content`, `check`, `geo`, `docker-build`, `docker-up`.
- [x] UI/UX Pro Max and related skills in `.claude/skills/`.
- [ ] **21st.dev**: its registry needs an API key (`API_KEY_21ST`). Nothing in the design depends on it.
- [ ] Favicon: waiting for the gold-on-teal square (architecture §8.3).
- [ ] Optional: a Vite compression plugin so `gzip_static` has `.gz` files to serve.
- [ ] Not a git repository yet.

The current `App.tsx` is a token and font smoke page, not the real hero.

## Phase 1: Reference analysis and (optional) study clone

Tasks
- [x] Code-level study of fudo.tree-public-squares.com → `docs/reference-analysis.md` (structure, map mechanics, motion, palette, fonts).
- [ ] **Visual evidence**: screenshots at 1440×900 and 390×844 of intro, one chapter (entering, mid, leaving), transit, and outro. Save them in `tools/fudo-study/evidence/`
      (gitignored). Use the cloner workflow *or* a manual browser session.
- [ ] **Optional study clone** with `tools/ai-website-cloner-template` in a throwaway copy, following the exact steps in
      [cloner-assessment.md § Step-by-step](./cloner-assessment.md#step-by-step-for-our-case). Purpose: a runnable local reference for timing/feel and
      a page brief. It is **not** a code source for `frontend/`.
- [ ] Write a 1-page "what we take / what we change" list (in the cloner study's `docs/research/` or as an appendix to reference-analysis.md):
      e.g. *take*: pinned map stage, chapter template, HUD rail, transit counter, info panels, reduced-motion discipline; *change*: SVG interactive map,
      language switcher, chapter index, accessible map, warm palette.

Deliverables: screenshots, the take/change list, optionally `tools/fudo-study` running on `localhost:3000`.
**AC**: every reference section has a named equivalent (or an explicit "not doing") in our section list. No reference asset or text is present anywhere under `frontend/`.

## Phase 2: Design system

Tasks
- Tokens in `src/index.css` `@theme`: the **identity palette** (architecture §8.2: cream, sand-light, sand, sand-gold, gold-pale, gold, gold-deep, teal-wash, teal-glow, teal, teal-deep, teal-night,
  ink, ink-soft, plum, plum-deep, steam) and gradients (stage, sand, gold), fonts (§5.3), radii, spacing rhythm, z-layers (`stage`, `panel`, `hud`, `header`, `gate`). Map the shadcn semantic variables onto them. One theme, plus the `.stage` remap for teal sections.
- Stage and sand gradients in CSS. Ribbon-wave layers traced from the identity `.ai` (Phase 2b).
- Per-language font variables (`:root:lang(th)` override). Thai rules (line-height, no tracking, no uppercase). Vietnamese diacritic-safe leading.
- Core primitives through the CLI: `npx shadcn@latest add dialog sheet tooltip hover-card toggle-group scroll-area`.
- `features/steam` prototypes (architecture §7.5): one SVG ribbon bundle with DrawSVG + MorphSVG, one wisp, one dewdrop, one gradient-wash mask reveal. Tune the "silky" timing here, before chapters exist.
- `<BrandLockup variant="gold | teal | mark">` from the identity artwork (architecture §8.3). Interim: `Asset 32.png` for `gold`; swap to the designer's SVGs when they arrive.
- A `/dev/styleguide` route (dev-only): colours with contrast, type scale in **all three** languages with stress strings
  (`PHỞ TRÁNG KÌM · Ấm Ổ Ữ Ỵ`, `เฝอเป็ดย่างกาวบั่ง ปั้น ฟ้า`, `Phở Nam Định — Nam Định-style phở`), buttons, panels, focus states, steam primitives.
- Use the installed **UI/UX Pro Max** skill (`.claude/skills/ui-ux-pro-max`) for checks only, for example `--domain ux` and `--domain gsap` searches. Its generated palettes are generic. The identity wins.

Deliverable: the styleguide route.
**AC**: every text/background pair used for text is ≥ 4.5:1 (≥ 3:1 for ≥ 24 px). Pale pigments are never used for text. The Vietnamese stress string shows no clipped or misplaced diacritics at any display size.
The Thai string shows no broken marks, and Latin and Vietnamese names inside Thai render in one family. The steam prototypes read as "silky" (stakeholder sign-off) and hold 60 fps. Lighthouse a11y ≥ 95 on the styleguide.

## Phase 2b: Illustration and asset pipeline (runs in parallel from Phase 2 to Phase 6)

The **identity has arrived** (`docs/source/…sửa 12-11.ai`). Text, photos, dish illustrations and logo SVGs **do not exist yet**. The site must be buildable with placeholders and then upgraded asset by asset.

| Step | Detail |
|---|---|
| 1. Art brief | From the identity (`docs/references/Assest/1x/Asset 35.png`, architecture §8) and [content-brief.md](./content-brief.md): white fine line art over teal or sand gradients, ribbon waves with a gold sheen, plum landscape silhouettes, warm-white **steam** (never smoke), no bamboo, the ngũ hành motif, one consistent hand. Deliverables per dish: a line-art hero illustration (landscape 16:9 plus portrait 4:5 crop safe-zones) and 2–3 spot illustrations (ingredients, tools), all as **SVG**. Global: logo SVGs (5 variants), hero composition (logo ribbon → ribbon waves → bowl), ribbon-wave layers and landscape silhouettes as **editable SVG** |
| 2. Sourcing | Commission an illustrator (preferred) or produce in-house. If AI-assisted generation is used for drafts, final assets must be reviewed and cleaned up for consistency and licence clarity. Record `credit` and licence per asset |
| 3. Placeholders | Every `Asset` starts as `status: 'placeholder'`: a flat `sand-light` card with a dashed `ink/20` outline, the dish name and the intended composition note, at the final aspect ratio (so layout and CLS are final from day 1) |
| 4. Processing | Masters (PSD/TIFF/SVG) live **outside** the repo (shared drive). Exports: AVIF + WebP at 640/1024/1600 px via `vite-imagetools` or a `sharp` script; transparent washes as WebP with alpha; SVG ribbons optimised with SVGO (keep path ids for MorphSVG). Budgets in architecture §10 |
| 5. Review gate | Checklist per asset: steam not smoke (no grey/black plumes), no bamboo, Bangkok depictions free of religious/royal symbols, no UNESCO emblem, culturally accurate dish (garnish, bowl, noodle type), alt text in en/th/vi. The reviewer name goes into `asset.review`, and `check:content` rejects a `final` asset without it |
| 6. Swap | Change `status` to `final` and replace `src`. No code changes |

**AC**: every dish chapter renders with placeholders at the final aspect ratios. Swapping one placeholder for a final asset needs only a content-data change. No asset reaches `final` without a recorded review.

## Phase 3: Language gate and i18n (en / th / vi)

Tasks
- **Add English** (scaffold has vi/th only): `en.json` (the reference shape for TS typing), `SUPPORTED_LANGUAGES = ['en','th','vi']`, **`fallbackLng: 'en'`**, and a third gate option. Order: English · ภาษาไทย · Tiếng Việt.
- Gate (exists, built on BlurText): make it a proper dialog (focus trap, `aria-modal`, each label with `lang`), pre-highlight from `navigator.language` (vi → vi, th → th, else en),
  add the teal stage gradient with soft steam, and make it reduced-motion safe. The greeting becomes trilingual (e.g. "Hello · สวัสดี · Xin chào").
- Header `LanguageSwitch` (`EN | TH | VI` toggle group) that keeps the current chapter: remember the chapter → change language → `document.fonts.ready` → `ScrollTrigger.refresh()` → restore.
- Decide on URL-prefixed routes (`/en`, `/th`, `/vi`; recommended). If adopted: detection order `['path', 'localStorage']`, `/` redirects, `hreflang` links, per-language `document.title` and meta description.
- Split UI strings (`i18n/locales`) from long-form content (`content/locales/{en,th,vi}`) and lazy-load content per language.
- i18next TS key typing on `en.json`. `npm run check:content` enforces identical key sets across the three files, NFC, no empty values, and the **banned-terms glossary** (architecture §9.4).
- Translation workflow: Vietnamese editorial source → English and Thai by native or fluent translators, each briefed with the glossary (steam terms; no smoke and no bamboo terms; heritage wording; territorial names).

Deliverable: the full first-visit flow plus switching in three languages.
**AC**: a first visit always shows the three-option gate. A choice persists across reloads and the gate is not shown again. The switch works from any scroll position and lands on the same chapter.
`<html lang>` is correct for all three. Screen readers announce gate options in the right language. With storage disabled, the site still works (session-only choice). No untranslated keys. `check:content` passes.

## Phase 4: Map

**Start by reading [map-learnings.md](./map-learnings.md)**: the map in the first project (`../Pho-Thai/frontend`) already solved the data pipeline, the portrait insets, the camera and the scroll driver.
Rewrite it fresh in this repo, using v1 as the reference. Before building, update architecture §6.3 (the mapshaper `-explode` fix) and §6.6 (the single scroll driver) as described there.

Tasks
1. **Data**: add `frontend/scripts/build-geo.sh` (verbatim from architecture §6.3), run it, and commit `src/assets/geo/vn-34.topo.json` and `archipelagos.topo.json`.
   Add the geo unit test (34 features; Đà Nẵng reaches > 112.5°E; Khánh Hòa reaches > 117.5°E and < 8°N; HCMC includes Côn Đảo < 8.8°N).
2. **Static render**: `VietnamMap` loads the TopoJSON (`?url` + `fetch`, lazy), builds the projection with `fitExtent` per layout (landscape: full extent with
   archipelagos in place; portrait: mainland + **two insets**), and renders provinces, archipelagos with halos, the Biển Đông label and localized labels (en/th/vi), in the identity styling of architecture §6.8.
3. **Explore mode**: roving-tabindex keyboard navigation, hover/focus highlight, tooltip, select → Sheet/side panel, Esc, +/−/reset zoom.
4. **Camera**: `useMapCamera` (bounds → `{k,x,y}`, animated with GSAP on a proxy, `vector-effect: non-scaling-stroke`).
5. **Journey binding**: dish registry → ScrollTrigger per chapter → camera target, active-province wash, dewdrop pins, and the **steam trail** drawn between consecutive dish anchors (DrawSVG on scrub). The Nam Định → Pleiku transit and the outro frame Hoàng Sa and Trường Sa.
6. **HUD**: transit km counters (no latitude rail, dropped 2026-12-12) (distances computed from chapter anchors with `d3.geoDistance`).
7. *(Stretch)* Topographic contour texture: precompute contours from AWS Terrain Tiles with `d3-contour` at build time, simplify, clip to land, render as faint lines. Add the attribution.

Deliverables: `features/map/*`, `features/journey/*`, the geo build script and its outputs.
**AC (hard requirements)**
- Hoàng Sa and Trường Sa are **visible and labelled at every viewport width from 320 px to 2560 px**, in place or in an inset. They are labelled in the active language
  with the Vietnamese name, and announced to screen readers as part of Đà Nẵng and Khánh Hòa respectively. Phú Quốc, Côn Đảo, Lý Sơn, Bạch Long Vĩ and Cồn Cỏ are visible at desktop size.
- All 34 provinces are reachable by keyboard alone, and each has a correct localized name.
- Geo payload ≤ 40 KB gz. Map interaction INP < 200 ms on a mid-tier Android device (Chrome DevTools 4× CPU throttle).
- Journey: scrolling down and back up moves the camera smoothly and reversibly with no stuck states. Resizing or rotating keeps the map framed.

## Phase 4b: The book (between the hero and the map)

Design: [book-flow-research.md](./book-flow-research.md) (option C, decided 2026-12-12). Content: [content-flow.md](./content-flow.md) steps 2–4.

Tasks
1. `features/book`: lazy three.js scene with the closed book (cover texture from the identity: teal, gold logo, title, Chef Quân byline + photo placeholder). Soft light, a slow turn toward the viewer on scroll.
2. Cover opening in three.js, ending on the **handoff pose** (≈ `rotateX 27°`, `rotateZ -10°`, the CodePen reference in book-flow-research §4b), then a swap to the DOM spread aligned to it (FLIP).
3. DOM spreads with the CodePen technique: stacked page layers for thickness, pages lifting from the spine, `cream`/`sand-light` paper. Spread 1: inside cover + *Lời chào*. Page turn (CSS 3D + GSAP). Spread 2: bridge text + the printed map.
4. The dive: tilt → flat, scale into the right page, crossfade the printed map to the live `VietnamMap` (Phase 4), hand the camera to the journey driver. Fully reversible on scroll up.
5. Fallbacks: no WebGL → CSS 3D cover. Reduced motion → crossfades, no flips. Portrait → one page at a time. Buttons: "Open the book" / "Skip to the map".

**AC**: no visible jump at the three.js → DOM handoff or at the book → map handoff, in both scroll directions. Text on pages is real DOM in all three languages. three.js is not in the main chunk.
60 fps on a 2020-era laptop through the whole book section.

## Phase 5: Content sections

Tasks
- Content types and registry (`content/types.ts`, `dishes.ts`) from architecture §9. Seed the **9 dishes** in journey order (north → south) with province codes as mapped in architecture §9.1:
  Phở Tráng Kìm (Tuyên Quang 08) · Phở vịt quay Cao Bằng (04) · Phở Hà Nội (01) · Phở gà (01) · Phở cuốn Trúc Bạch (01) · Phở Nam Định (Ninh Bình 37) · Phở khô Pleiku (Gia Lai 52) · Phở chay Lái Thiêu (79) · Phở Sài Gòn (79).
- Sections, in the order of [content-flow.md](./content-flow.md): `HeroSection` (teal stage: gold logo → ribbon waves → line-art bowl, steam), `BookSection` (Phase 4b), `Chapter` (dish number, name, place incl. merger note, info panel with topics: broth / noodles / herbs / craft / heritage, illustration strip),
  `Transit` (steam trail; the Nam Định → Pleiku transit frames Hoàng Sa and Trường Sa; none inside the Hà Nội cluster, chapters 3–5, or the TP.HCM cluster, 8–9, where the camera holds and only the pin and panel change),
  the journey finale (free exploration of the same map; the separate `ExploreSection` was removed 2026-12-12), `ChefSection` (Chef Quân's 5-finger method, needs a version without the Hạ Long examples), `DiasporaSection` (optional), `SevenFlavoursSection` (pinned statement), `BangkokSection` (event; venue only once cleared), `OutroSection` (heritage note, thanks, the book closes on the back cover, credits, data attributions), `/:lang/about`.
- Editorial: per-dish keys `name`, `place`, `summary`, `story` (chapter paragraph) and `photoAlt` in `content/locales/*/dishes.json`. `story` and `photoAlt` drafted 2026-12-12 (Phở gà: placeholder, text pending from the client). Write Vietnamese copy, fact-check each dish and place claim (origin stories, villages, 2025 merger context such as "Nam Định, now part of Ninh Bình", the exact post-2025 commune for Tráng Kìm and ward for Trúc Bạch),
  then translate to English and Thai. Keep `docs/content-sources.md` with references per claim, starting with the Nhân Dân source for the national-heritage status of Phở Hà Nội and Phở Nam Định. *(Create it when content work starts.)*
- Heritage wording exactly as in architecture §9.3: national intangible cultural heritage for Phở Hà Nội and Phở Nam Định only, "a dossier for UNESCO is being prepared", **never** "UNESCO heritage".
- Media: line-art illustrations per Phase 2b (placeholders first). Photos are optional and must sit well with the teal/sand identity. Record credit, licence and review per file.

Deliverable: the complete page in three languages (placeholders allowed where art is pending).
**AC**: every confirmed dish has en + th + vi text, ≥ 1 asset (placeholder or final) with alt text in three languages, and its province highlights on the map. Every factual claim has a source entry.
`check:content` passes (no smoke/khói/ควัน, no bamboo/tre/trúc/ไผ่ outside "Trúc Bạch", no UNESCO claims). No reference-site text or media is used.

## Phase 6: Animation polish

Tasks
- `lib/gsap.ts` with plugin registration, defaults and `matchMedia`. Lenis wired to the ticker (motion-allowed only).
- Seven-flavours word reveal (English/Vietnamese: SplitText words. Thai: `Intl.Segmenter` words). Chapter title and panel entrances. DrawSVG coastline reveal on first map entry. Dewdrop condense and ripple. Counters.
- Silky steam system in production (architecture §7.5): hero ribbons (DrawSVG + MorphSVG), steam trail on the map, wisps over the bowl and the active region (≤ 2 filtered elements), gradient-wash bleed-ins. Evaluate React Bits *Threads*/*Silk* for the hero only if our SVG ribbons are not enough.
- Optional chapter "depth" layers (CSS 3D z-planes with a scroll dolly and a small pointer tilt on fine pointers), the reference's signature effect, done with our own imagery.
- Ambient ribbon-wave drift (slow, low amplitude). Custom cursor only if it does not hide the system cursor for accessibility (or skip it).
- Reduced-motion pass: every animation has a static equivalent (architecture §7.4).

Deliverable: the motion-complete site.
**AC**: motion reads as slow and silky, not flashy (stakeholder review against the identity). 60 fps scroll on a 2020-era laptop (Performance panel: no long tasks > 50 ms during scroll). Reduced-motion mode shows all content with no scrubbed motion.
No layout shift from animations (CLS < 0.05). No double animation (GSAP and `motion` on the same element).

## Phase 7: QA, accessibility and performance

Tasks
- Browsers: Chrome, Safari (macOS + iOS), Firefox, Samsung Internet. Check Thai line breaking in each.
- a11y: axe DevTools with zero serious issues; keyboard-only run-through (gate → journey → explore finale → switch language); VoiceOver (en + th + vi voices) and NVDA spot checks; 200% zoom; contrast.
- Perf: Lighthouse mobile ≥ 90 performance, ≥ 95 a11y, ≥ 95 best practices; bundle analysis (`rollup-plugin-visualizer`); verify lazy chunks and geo fetch timing.
- Content QA: native en, th and vi proofreads; diacritic/NFC check; territorial naming check (Hoàng Sa, Trường Sa, Biển Đông labels present in all three languages); `check:content` green; manual asset review log complete (steam not smoke, no bamboo, Bangkok imagery without religious/royal symbols, no UNESCO claims or emblems).
- Optional Playwright smoke tests: gate flow, language persistence, map keyboard selection, archipelago label visible at 390 px and 1440 px (screenshot assertions).

**AC**: all of the above thresholds are met. The bug list has no P1/P2 issues left open.

## Phase 8: Deploy

Tasks
- Build the image (`docker build -f infra/Dockerfile -t pho-thai-frontend .`) and run the compose stack. Verify `/healthz`, deep links (`/th/dish/pho-nam-dinh`) and the cache headers (`curl -I`).
- Add the nginx hardening from architecture §11 (CSP, gzip_static/precompressed assets, Permissions-Policy).
- Choose a host (any Docker host or VPS; behind Caddy/Traefik for TLS) and set a domain plus `og:image` per language.

**AC**: production URL serves all three languages. A hard reload of any deep link works. Hashed assets return `Cache-Control: immutable` and `index.html` returns `no-cache`. The image contains no `tools/` content.

---

## Where `tools/ai-website-cloner-template` fits

```mermaid
flowchart LR
  T[tools/ai-website-cloner-template<br/>pristine] -->|copy| S[tools/fudo-study<br/>gitignored, local only]
  S -->|/clone-website + browser MCP| R[Next.js study clone<br/>+ docs/research brief + screenshots]
  R -->|read, measure, compare| D[Our decisions:<br/>section list, timings,<br/>scroll lengths, easing]
  D --> F[frontend/ — written fresh<br/>Vite + our content + our map]
  R -.->|NO copying of assets/text| F
```

It is used only in **Phase 1** (and optionally as a side-by-side "feel" benchmark in Phase 6). We port *measurements and patterns*
(section heights, scrub values, easing, panel structure), not files. Details and commands are in [cloner-assessment.md](./cloner-assessment.md).

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Map data omits or misassigns Hoàng Sa / Trường Sa, or simplification drops islets | Unacceptable (political/legal and core requirement) | Use thanglequoc data (islands inside Đà Nẵng/Khánh Hòa) and `keep-shapes`. A separate archipelago layer plus halos plus insets. Unit test on bounding boxes. Never use Natural Earth / HDX island features |
| Source data changes or has errors (e.g. Free-GIS-Data mislabels Đồng Tháp and lacks Côn Đảo) | Wrong map | Pin the source commit in `build-geo.sh` once stable. Cross-check against a second source. Labels come from our i18n files, not geometry properties |
| Thai typography breaks (split animations, tracking, mixed fonts) | Broken look for the Thai audience | `Intl.Segmenter`, no char splitting, Thai-specific CSS, a styleguide stress test, native review |
| Thai territorial terms translated with the "South China Sea" framing | Contradicts the site's stance | Glossary with fixed translations (`ทะเลตะวันออก (Biển Đông)`, Vietnamese names in parentheses) and translator brief |
| Scroll choreography gets fragile (pin drift after resize, font load or language switch) | Janky UX | `invalidateOnRefresh`, `ScrollTrigger.refresh()` after fonts and language change, sticky over pin, `ignoreMobileResize` |
| Library overlap (GSAP and `motion` from 21st.dev) | Conflicting animations, bundle bloat | The rule in architecture §7.2. Audit deps before each `shadcn add`. Bundle visualizer in CI |
| Copyright: reference assets or text leak into our app via the cloner | Legal and ethical | Clone only into gitignored `tools/fudo-study`. Never import from it. Check in P1/P5 AC. Their robots.txt says `use=reference, ai-train=no` |
| Factual errors in food history (origin claims are contested) | Credibility | `content-sources.md`, hedged phrasing ("theo nhiều tư liệu…"), expert or native review |
| Illustrations and logo SVGs not ready (the identity exists; text, photos, dish art and logo SVGs do not) | Site looks unfinished, launch slips | Phase 2b: placeholders at final aspect ratios from day 1, `<BrandLockup>` on the PNG export, CSS gradients, SVG ribbons traced from the `.ai`. Swap assets by data change only |
| Guardrail breach ("smoke"/"khói"/"ควัน", bamboo, Bangkok religious/royal imagery, "UNESCO heritage") | Brand and client violation, factual error | `check:content` in `npm run check` and CI (text), mandatory asset review recorded in data (images), translator glossary, final content QA in Phase 7 |
| False positive on "Trúc" (bamboo ban) vs the dish name "Phở cuốn Trúc Bạch" | Lint blocks valid content | Allowlist the proper noun in the rule. Unit test the checker with both cases |
| Post-2025 commune/ward names (Tráng Kìm, Trúc Bạch) wrong | Factual error | Verify against Resolution 1684/NQ-UBTVQH15 (Tuyên Quang) and Hà Nội's 2025 ward list before publishing. Until verified, cite the province only |
| Third language (en) increases translation and QA load | Slower content | English as the UI reference shape, a shared glossary, key parity enforced by `check:content` |
| Visual effects (filters, large gradient and wave layers) hurt performance | Jank, slow LCP | Filters only on large static layers, ≤ 2 animated wisps, asset budgets (architecture §10), low-end and reduced-motion fallbacks |
| 21st.dev registry needs an API key (403) | Components unavailable | Not on the critical path. Use shadcn primitives and our own components. If needed, use a personal key via env var, never committed |
| Performance on low-end phones (pinned sections, many SVG paths, video) | Poor INP/LCP | Lazy chunks, CSS-only hover, cap DPR for any canvas, `preload="none"` video, pause loops when hidden |

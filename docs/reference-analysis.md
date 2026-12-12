# Reference analysis — FŪDO 風土 (fudo.tree-public-squares.com)

> Studied 2026-12-08 from the live site's served HTML, inline CSS, the main JS bundle
> (`/_astro/FudoImmersivePage.astro_astro_type_script_index_0_lang.BA_PCVde.js`) and its data files.
> Purpose: understand structure, interaction and motion **for inspiration only**. Their photos, videos, copy,
> logo and fonts subsets are © Tree Public Squares / Yuki Matsuda and must not be copied (see
> [cloner-assessment.md](./cloner-assessment.md#copyright-and-ethics)).

## What I could and could not observe

| Observed directly (high confidence) | Not observed (inferred or unknown) |
|---|---|
| Full server-rendered HTML (Astro 7.1.3 static build): every section, all text, all image/video URLs, Tailwind v4 classes | No screenshots / real browser rendering: I had no browser tool in this session, so visual feel, real timing and mobile layout come from reading the code, not from watching it |
| Inline CSS: `@font-face`, color values, keyframes | Exact look of the WebGL shaders (fog, "second view", depth-of-field). I read their uniforms and structure, not the rendered pixels |
| Main JS bundle (minified): GSAP + ScrollTrigger, Lenis 1.3.25, three.js (lazy-imported), all scroll/map logic | Any behaviour that depends on the GPU or device, such as frame rate or the low-power fallbacks |
| Map data: `/models/japan.geo.json`, `/models/japan.height.json`, inline `#zekkeiData` JSON | |
| `robots.txt` (content signals: `search=yes, ai-train=no, use=reference`; blocks ClaudeBot, GPTBot, etc.) | |

## Stack in one line

Astro static page + Tailwind v4 + GSAP 3 / ScrollTrigger (with `scrub`) + Lenis smooth scroll (`duration: 1.45`, driven by `gsap.ticker`) + three.js (lazy `import()`, three separate WebGL canvases) + plain DOM 3D transforms. Google Analytics only loads after a consent banner, and its config lives in `localStorage`.

## Page flow (one long page, north → south)

```
#bgAurora (fixed, animated radial gradients + grain)      #worldCanvas (fixed WebGL terrain map)
#siteHeader (fixed: logo)   #cur (custom cursor)   #latRail (fixed right-side latitude scale "n 43.08°")

1. #introSec      h-[300vh] sticky   giant vertical "風土" (Hina Mincho, writing-mode vertical-rl),
                                     3D curved "media wall" of 24 photo tiles drifting horizontally,
                                     fog shader canvas, then a word-by-word revealed statement (.sw spans)
2. #hokkaido      chapter 01  h-[200vh] lg:h-[340vh]
   .transit       h-[160vh]   "0 → 440 km" counter, "transit 01 → 02 / n 43.08° → n 39.56°"
3. #tohoku        chapter 02
   .transit       "440 → 1160 km"
4. #kii           chapter 03
   .transit       "1160 → 1670 km"
5. #kyushu        chapter 04
6. #outro         min-h-screen closing statement, credits, "Analytics settings" button
aside#analyticsConsent (cookie/analytics banner)
```

### Chapter anatomy (repeated four times, same template)

- **Pinned 3D "world"** (`sticky h-screen`, `perspective:1100px`, `transform-style:preserve-3d`). Layers sit at different
  `translateZ` depths (`data-z` −2000 hero photo, −450 and −950 floating photos, −1350 giant kanji like 北海道).
  As you scroll (ScrollTrigger `scrub: .7`) the camera dollies through the layers. Mouse movement tilts the
  world a little with `gsap.quickTo` on `rotationX/Y` (±1.8°/2.5°), and only when `(pointer: fine)`.
- **HUD** (top-left, mono, lowercase): `No.01 - HOKKAIDO` and a one-line poetic subtitle.
- **Title** (bottom-left): huge uppercase `Hokkaidō` (`clamp(2.8rem, 8vw, 6.5rem)`), fades and slides in at a set scroll progress.
- **Info panel** `.ch-info`: a translucent dark panel (`rgba(13,12,15,.88)` + `backdrop-filter: blur(14px)`) that scrolls
  over the pinned scene. It holds a mono lede, a body paragraph, and a 2–3 column grid of topics. Each topic has a mono
  label that mixes languages (`nature — 自然`, `history — 歴史`, `festival — 祭`), a paragraph, and a horizontal
  snap-scrolling strip of photos and muted autoplay videos. An IntersectionObserver plays or pauses the videos.
- **Transit interlude**: a pinned full-screen number counting km between chapters (ease-out quad on scroll progress).

## The Japan map — how it actually works

This is the part the user liked most. It is **not** an SVG and it does not respond to clicks. It is a
**scroll-driven WebGL camera flight over a topographic contour-line rendering of Japan**:

1. **Data**: `japan.geo.json` (7 KB, a single MultiPolygon from *Natural Earth 50m*, public domain) and a DEM heightmap
   `japan.height.png` with metadata in `japan.height.json` (`"source": "AWS Terrain Tiles (Mapzen terrarium) z6"`, 936×1001,
   10-bit elevation packed into R and G channels, max 2,934 m).
2. **Build at runtime**: the coastline is rasterised into a grid (resolution depends on viewport: 420–900 columns). A distance
   transform fades elevation near the coast. Elevation is sampled from the heightmap, then **marching squares**
   produces contour lines every 100–230 m. Lines are drawn as `LineSegments` in warm off-white `#F2EFE9` at 60% opacity,
   shaded by a fake light direction. The coastline is drawn as a separate line set.
3. **Region → content mapping** comes from inline JSON `#zekkeiData`:
   - `areas[]`: one lat/lon bounding box per chapter. The coast segments inside the box get an additive glow "halo" and a radial
     fill sprite. The active chapter's area fades in and the others fade out.
   - `pins[]`: points of interest with `ch` (chapter index). Each pin is an orange (`#E2652B`) ring with a sphere and a glowing vertical
     "needle" cylinder. Pins of the active chapter emit a repeating expanding "ping" ring.
   - `path[]`: `[lon, cameraHeight, lat]` control points → `CatmullRomCurve3`. Scroll position is mapped piecewise onto the curve,
     with anchors at the vertical centre of each chapter and each transit section. The camera eases along it (`lerp 0.07`), so scrolling
     literally *flies you south* over Japan.
   - `anchorLats[]` drive the right-hand **latitude rail**: a dot moves along a 58vh line labelled n45°…n32°, with a live
     readout such as `n 39.56°` interpolated between chapters.
4. **Post-processing**: render-to-texture with a depth buffer and a custom depth-of-field shader (focus distance = camera→target).
   Scene fog `#101816`. In the outro the camera pulls back to frame the whole country (`fitToBounds` solver).
5. **Performance hygiene**: three.js is dynamically imported only after the first user input (`wheel/touchstart/pointerdown/keydown/scroll`).
   Pixel ratio is capped at 1.5, `powerPreference: low-power`, render loops skip when `document.hidden` or when off-screen, and the fog shader is capped
   at 30 fps with pixel ratio 0.5.

**Takeaway for us**: the magic comes from (a) the map being a *persistent background stage* that changes as the story
scrolls, (b) a calm topographic line aesthetic, (c) a clear region → chapter → pins data model, and (d) small
instrument-style HUD details (latitude rail, km counter). We can get all four with **d3-geo + SVG + GSAP** in a
Vietnamese form, and we can add actual interactivity (hover/click provinces), which the reference does not have. See
[architecture.md § Map](./architecture.md#6-map-architecture).

## Typography

| Role | Font | Notes |
|---|---|---|
| Body + headings (everything by default) | **Shippori Mincho / Shippori Mincho B1** (serif, Japanese Mincho), self-hosted subset woff2 | `body { font-family: Shippori Mincho, … serif }` |
| Giant intro glyphs `風土` | **Hina Mincho**, preloaded, subset to only the glyphs used | `writing-mode: vertical-rl`, 41–55vh |
| Data / HUD / labels (`.font-data`) | **Space Mono** (has a Vietnamese subset) | lowercase, tracking 0.08–0.14em, 0.55–0.72rem |
| Loaded but secondary | Space Grotesk Variable | |

Patterns worth borrowing: a cultural display face for the hero glyphs, paired with a technical mono for "instrument" text; very large
uppercase chapter titles with tight leading (0.95) and negative tracking; mono labels that mix two languages (`history — 歴史`).
For us, that becomes something like `lịch sử — ประวัติศาสตร์`.

## Color palette (observed)

| Token | Value | Use |
|---|---|---|
| Page base | `#111013` / `#0b0a0d` | body background, overlays |
| Map / fog base | `#101816` | aurora layer + three.js fog (dark green-black) |
| Aurora glows | `#90cfbd`, `#7cb3a3`, `#71a294`, `#405b53` (alpha) | three slowly drifting radial gradients (34s / 46s / 58s alternate) |
| Ink | `#F2EFE9` | text, contour lines |
| Panel | `rgba(13,12,15,.88)` + blur | chapter info panels |
| Accent red | `#C2342A` | small accents |
| Pin orange / glow | `#E2652B`, `#FFCF9A` | map pins |

Overall: near-black, desaturated sea-green atmosphere, warm paper-white ink, one hot accent. White text uses many opacity steps
(`/90 /70 /60 /45 /40 /30`) to create hierarchy without extra colours.

## Motion & scroll patterns

- Lenis smooth scrolling (disabled entirely under `prefers-reduced-motion`; the whole motion block is wrapped in `if (!reducedMotion)`).
- ScrollTrigger timelines with `scrub: .7` on pinned (`sticky`) sections that are 160–340vh tall.
- Word-by-word statement reveal (`.sw` spans) synced to scroll.
- 3D CSS dolly through z-layered images per chapter, plus a pointer tilt.
- `.ch-info` panels: `from {opacity:0, y:36}` when they enter (`start: top 88%`, `once`).
- Counters (`km`) and readouts (`n 39.56°`) bound to scroll progress.
- A custom cursor (SVG arrow) with `quickTo` follow, which scales on `[data-hover]` and hides over links. Only for fine pointers.
- Ambient: aurora gradient keyframes, grain overlay, a drifting photo wall on a curved surface, and fog noise shader.

## Navigation

There is effectively none: a fixed logo (links to the parent studio site), the latitude rail as a progress indicator, and
the outro credits. There is no menu, no language switcher (English only) and no chapter jump links. **We need more**: a language switch,
a chapter index / map-based jump navigation, and keyboard-accessible region selection.

## Accessibility notes (good and bad)

- Good: `h1.sr-only`, decorative canvases have `aria-hidden`, reduced motion disables Lenis and timelines, the consent banner has `aria-live`,
  buttons are at least 44px tall.
- Gaps we should not copy: the map is not accessible at all (canvas, no text alternative beyond the chapters), the transit sections are
  `aria-hidden`, and the custom cursor hides the system cursor.

## Assets inventory (for scale, not reuse)

24 WebP photos in the intro wall, about 4 hero and plane images per chapter, plus about 5 gallery items per topic. MP4 clips are under `/video/<chapter>/`.
The OG image is `/img/zekkei-ogi.jpg`. All of it is the studio's own photography, so **do not reuse it**. Our imagery is commissioned watercolor illustration
(see [content-brief.md](./content-brief.md) and the asset pipeline in the implementation plan, Phase 2b).

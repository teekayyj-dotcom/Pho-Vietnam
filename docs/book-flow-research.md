# Research: the "book" flow (hero → 3D book → greeting → map)

Status: **research only, nothing built** (2026-12-12). **Decided:** option **C** (three.js for the closed book and the cover opening, DOM for every page with text). Phở hải sản Hạ Long is dropped from the whole site and Phở chay is added. The section order and the text of every step are in [content-flow.md](./content-flow.md).

Sources read: the client's book text `docs/source/01_Sach_anh_Pho_Viet_Nam_v07 (van ban trich xuat).txt` (v07), the identity file
`docs/source/GUI LONG_PHO_NHAN DIEN sửa 12-11.ai` (a PDF-compatible .ai: poster and banner layouts), and the v1 map (see [map-learnings.md](./map-learnings.md)).

## 1. Proposed flow

```mermaid
flowchart LR
  G[Language gate] --> H[Hero]
  H --> B[3D book, closed<br/>front cover]
  B -->|scroll: cover opens| S1[Spread 1<br/>inside cover · Lời chào]
  S1 -->|scroll: page turns| S2[Spread 2<br/>bridge text · map printed on the page]
  S2 -->|scroll: dive into the page| J[Map journey<br/>8 dishes, as in v1]
  J -->|finale: free exploration| O[Outro<br/>optional: book closes on the back cover]
```

| Step | What the visitor sees | Content source |
|---|---|---|
| Hero | Unchanged (rice husk → ribbons → pot, silky steam) | architecture §4.2 |
| Closed book | A book lying at a slight angle on the cream page, lit softly. It turns toward the viewer as you scroll | Cover (§2) |
| Cover opens | The cover swings open around the spine. Left: inside front cover. Right: **Lời chào** (greeting) | Book p.01 "Lời chào" |
| Page turns | Right page turns. Left: a short bridge text. Right: the map of Vietnam, "printed" on the page in the map's own colours (architecture §6.8) | Bridge: book p.08 "Phở là ký ức. Theo chân phở, ta đi qua những miền di sản của Việt Nam…" |
| Into the map | The book flattens and the camera moves into the right page until it fills the screen. The printed map hands off to the live SVG map and the journey starts | v1 map (§4) |
| Outro (optional) | After the journey the book closes on the back cover: "Một kỷ niệm về phở Việt Nam." | Book back cover |

Everything is scroll-driven (one pinned GSAP timeline), reversible on scroll up, with **"Open the book"** and **"Skip to the map"** buttons for keyboard users and impatient visitors.

## 2. What goes on the front cover

From the identity file (poster layouts) and the book:

| Element | Value found | Note |
|---|---|---|
| Logo | **PHỞ** in gold/teal with a ribbon swash on the hook of Ở, **Việt Nam** in script, **A HERITAGE JOURNEY** in spaced caps | Need the logo as SVG |
| Title in text | Book: **"PHỞ VIỆT NAM – HÀNH TRÌNH DI SẢN"**. Greeting: the programme message is **"Phở – Hành trình di sản"** | You asked for "Phở – Hành trình di sản". Which one goes on the cover? |
| Author / byline | **Chef Quân (Nguyễn Thường Quân)**. Pages 02–09 are in his first-person voice, and pages 05–06 are marked "Theo Chef Quân" | The book itself does not print "by Chef Quân" on the cover. Confirm the byline wording |
| Chef photo | The book captions it "Ảnh xem trước, **chờ quyền công bố** và ảnh gốc thay thế" (preview, publication rights pending) | Cannot go live until the rights and the original are confirmed |
| Kind of book | "Sách ảnh lưu niệm" (souvenir photo book) | Small caption |
| Organisers | Cục Ngoại vụ và Ngoại giao Văn hóa, Bộ Ngoại giao (Department of External Affairs and Cultural Diplomacy, Ministry of Foreign Affairs) · Đại sứ quán nước CHXHCN Việt Nam tại Thái Lan (Embassy of the S.R. of Viet Nam in Thailand), each with the **national emblem** | Use only the client's approved artwork. Never redraw the emblem |
| Place / date | **Bangkok, 22–23/12/2026** (identity). The book p.17 says 23/12/2026, and the venue (the embassy garden, with its address) is marked "chờ xác nhận quyền công bố" | Do not publish the address until it is confirmed |

Visual reference for the cover: the identity posters (**teal stage gradient, gold logo, ribbon waves**; architecture §8, which now follows the identity). The **inside pages are `cream` / `sand-light`**, the same colours as the map's land and page, so the map page flows straight into the live map.

## 3. How to build the 3D book: three options

| | A. CSS 3D + GSAP | B. three.js (WebGL) | C. Hybrid |
|---|---|---|---|
| How | Pages are DOM elements in a `preserve-3d` container. The cover and pages `rotateY` around the spine (`transform-origin: left`), `backface-visibility: hidden`, edge strips fake the thickness, and a gradient overlay fakes the shading while a page turns | Cover and pages are meshes. Pages are `SkinnedMesh` with bones, so they **curl** while turning. Textures come from images or a canvas, with real light and shadow | three.js only for the closed book and the cover opening. When the cover lies flat, swap to a DOM spread aligned pixel for pixel (FLIP), then continue as in A |
| Page text | Real text: i18n, Thai and Vietnamese fonts, selectable, read by screen readers, sharp at any zoom | Text baked into textures: redraw per language, blurry on zoom, needs a hidden DOM copy for accessibility | Real text on every page with words |
| Feel | Clean and elegant. Pages turn stiffly (no curl), but shading and a slight skew hide most of it | The most "wow": light, shadow, curling paper | 3D where it matters (the closed book), DOM where text matters |
| Cost | Small, no new dependency (GSAP is installed) | +~150 KB gz (three.js), GPU load on low-end phones, needs a non-WebGL fallback | Like B for the cover only. The swap needs care |
| Map handoff | Easy: the map page is already DOM/SVG | Hard: WebGL page → SVG map | Easy (DOM at that point) |

Page-flip libraries (StPageFlip, turn.js) give a curl but are driven by click and drag, not by a scrubbed scroll timeline, and turn.js 4 has a commercial licence. Not recommended.

**Decision (2026-12-12): C.** three.js renders the closed book and the cover opening. The moment the cover lies flat, the three.js canvas hands off to a DOM spread aligned to it (FLIP), and page turns after that are CSS 3D + GSAP as in A. three.js is lazy-loaded, so it does not weigh on the first paint of the hero. Fallback without WebGL: a CSS 3D cover (option A).

## 4. Handing off from the book to the map

The key idea: **the map is already printed on the right page of spread 2**, in the same projection and the same colours as the live map. Nothing "changes": we just move into the page.

1. Spread 2 renders the right page with a static copy of the map (the same `computeFrame` output, v1 `layout.ts`, `overview` mode).
2. Scrolling flattens the book (`rotateX` → 0) and scales and translates it so the right page fills the viewport.
3. The page's on-screen rect is measured against the pinned map stage (FLIP), so the printed map lands exactly where the live `VietnamMap` sits.
4. A short crossfade swaps them, the book is hidden, and the journey driver takes over the camera from `home()`. On scroll up it runs in reverse.
5. Mobile portrait: show **one page at a time** (no spread). The map page uses the portrait layout with the Hoàng Sa / Trường Sa insets, as in v1.

Alternative for later: a steam ribbon lifts off the page and draws the coastline (DrawSVG) as the camera dives in.

Accessibility and performance:
- The book is decorative motion around real content. DOM order = reading order (cover text → greeting → bridge → map).
- Reduced motion: no flips. Crossfade between spreads.
- The book section loads with the page, and the map module stays lazy until spread 2 is near the viewport (v1 `useNearViewport`).

## 4b. Reference: CodePen "Book project, CSS" (sabanna/ZxQXQv)

Studied 2026-12-12 from the source the user pasted. Pure CSS, no real JavaScript (the jQuery and `webflow.js` tags are Webflow export leftovers).
It is a **static open book**, with no cover opening and no page turn. The only interaction is `:hover`.

**How it works**
- `.scene` has `perspective: 4000px`. `.book-wrap` (`preserve-3d`) is tilted with `rotateX(27deg) rotateZ(-10deg)`, and on hover it eases to `rotateX(13deg) rotateZ(-3deg)` over 2 s (`cubic-bezier(.165,.84,.44,1)`).
- Each half (`.left-side`, `.right-side`) has a cover board plus **4 blank page layers** at `translateZ(5/10/20/30px)` with x offsets of 2–15 px, so the page block has visible **thickness** at the edge.
- The text page sits on top at `translateZ(32px)` and is turned slightly away from the spine (`rotateY(17deg)` left, `-3deg` right, origin at the spine), so the paper seems to rise from the binding.
- Paper is faked with inset `box-shadow`s, a spine strip with a striped `linear-gradient`, and a folded corner from three gradient boxes.

**What we can use**
1. **The handoff pose for option C.** The three.js cover opening should end with the camera matching this tilt (≈ `rotateX 27°`, `rotateZ -10°`), so the DOM spread replaces the WebGL book without a jump.
2. **The scroll motion for spread 2 → map.** The pen's hover (tilted → flatter) is the motion we need, driven by scroll instead: tilt `27° / -10°` → `0° / 0°`, then scale into the right page (§4).
3. **Page-block thickness** from stacked layers, and pages lifting from the spine by a few degrees. Cheap and convincing, with real text.
4. **The no-WebGL fallback** for the closed book: the same structure with a cover layer on top.

**What we change**
- Rewrite it as one React component with tokens (`cream`/`sand-light` pages, teal cover, gold details). No Webflow classes, jQuery or Google Fonts CDN (we self-host fonts).
- Replace `position: fixed` inside transformed parents (it only works because a transform creates a containing block) with `position: absolute`.
- Fonts in `vw` (`0.85vw` ≈ 11 px on a laptop, unreadable on phones) become a `clamp()` scale. Portrait shows **one page at a time**.
- Hover becomes a GSAP ScrollTrigger timeline, plus a keyboard path, with a reduced-motion variant.
- Keep shadows static and animate only `transform` / `opacity`, because many large `box-shadow`s on `preserve-3d` layers can stutter while animating.
- Brown leather and Whitman poems are not reused. It is a public CodePen (MIT by default); we take the technique, not the files.

## 5. Resolved on 2026-12-12

- Build: option **C**.
- Phở hải sản Hạ Long: **dropped from the whole site**. Passages of the book text that depend on it (p.03; the examples in pp.05–06; p.09 except its last paragraph; station 06) are not used.
- Phở chay: **added** as a dish (Lái Thiêu, TP.HCM 79). See [content-flow.md](./content-flow.md) §3.
- Cover look: follows the identity (architecture §8 was updated to the identity).

## 6. Still open

1. Cover title: "Phở – Hành trình di sản" or "Phở Việt Nam – Hành trình di sản" (the logo reads *PHỞ Việt Nam · A Heritage Journey*).
2. Byline wording ("by Chef Quân" / "Chef Nguyễn Thường Quân"), and when the chef photo will be cleared for publication.
3. Whether the organisers' names and the national emblem appear on the web cover (approved artwork needed).
4. Deadline: is a launch before 22/12/2026 needed?

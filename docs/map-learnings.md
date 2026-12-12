# Map learnings from Pho-Thai v1

What the first project (`../Pho-Thai/frontend`, studied 2026-12-12) did for the map, what worked, and what to carry into Phase 4 of
[implementation-plan.md](./implementation-plan.md). **Nothing is built in this repo yet.** This is a reading guide, not a port: rewrite
the code fresh when Phase 4 starts, and use v1 as the reference.

Paths below are relative to `../Pho-Thai/frontend/`.

## 1. File map

| v1 file | Lines | Role |
|---|---|---|
| `scripts/build-geo.sh` | ~140 | Downloads 34 province GeoJSON files (pinned commit), builds both TopoJSON files with mapshaper, then **verifies** the islands survived |
| `src/assets/geo/SOURCES.md` | | Source, licence, required attribution, processing notes, output sizes |
| `src/features/map/geo.ts` | 88 | Fetches and decodes TopoJSON once (memoised promise for React `use()`); derives `mainland` (archipelago parts removed) and the merged `country` outline |
| `src/features/map/layout.ts` | 152 | `computeFrame(geo, w, h)`: picks landscape/portrait, fits a Mercator projection, precomputes every path string, places the portrait insets, returns `fullBounds` |
| `src/features/map/camera.ts` | 151 | `MapCamera` class: framing maths, `apply()` writes the `<g>` transform directly, `tweenTo()` with GSAP, subscribers |
| `src/features/map/useMapCamera.ts` | 54 | `frameProvinces(codes)`, `flyTo`, `jumpTo`, `home` |
| `src/features/map/VietnamMapImpl.tsx` | 518 | The SVG: sea, coast wash, provinces, coastline, archipelagos/insets, focus ring, camera layer, screen-space overlay, tooltip, zoom buttons |
| `src/features/map/VietnamMap.tsx` | 45 | `lazy()` + `Suspense` + error boundary wrapper |
| `src/features/map/MapContext.ts` | 30 | Shares `{ mode, geo, frame, camera }` with layers rendered inside the map |
| `src/features/map/useNearViewport.ts` | 30 | IntersectionObserver: mount the map only when it comes near the viewport |
| `src/features/map/CountryOverviewMap.tsx` | 30 | Static whole-country frame for the outro |
| `src/features/map/map.css` | | Watercolor styling with tokens; no filters on province paths |
| `src/features/journey/JourneyDriver.tsx` | 229 | Scroll → camera, steam trail, latitude rail (dropped in v2) and active chapter |
| `src/features/journey/SteamTrail.tsx` | 63 | Trail paths between stop anchors (`d3-shape` `curveBasis`) |
| `src/features/journey/chapters.ts` | 49 | Segments, computed km, the sea leg and its waypoints, latitude rail extent (not needed in v2) |

v1 dependencies for the map: `d3-geo`, `d3-shape`, `topojson-client`, `gsap` + `@gsap/react`, dev `mapshaper` (plus the matching `@types/*`).
**No three.js:** the map is plain SVG.

## 2. Data pipeline: reuse almost as is

- Source: `thanglequoc/vietnamese-provinces-database` (MIT), pinned commit `8b78ba5…`, 34 units after the 1 July 2025 reform. The `id` is the official province code.
- **Lesson:** mapshaper's `keep-shapes` protects whole features only, not the parts of a MultiPolygon. The one-liner in architecture §6.3 dropped
  Bạch Long Vĩ and many Hoàng Sa / Trường Sa islets. Fix: `-explode` → `-simplify 8% weighted keep-shapes` → `-dissolve code` → `-clean`.
  **Update architecture §6.3 to this version** when Phase 4 starts.
- A second, more detailed layer `archipelagos.topo.json` is clipped by bbox from Đà Nẵng (48) and Khánh Hòa (56), with quantization 1e6.
- The script **fails the build** unless all 34 provinces are there, and Hoàng Sa, Trường Sa, Côn Đảo, Phú Quốc, Bạch Long Vĩ, Cồn Cỏ and Lý Sơn are each found
  inside their province's bbox. The archipelago layer must also keep every source island polygon. Keep this check: it turns the territorial requirement into a test.
- Output: 28.5 KB + 8.0 KB gz = **36.5 KB gz**, within the 40 KB budget. The generated files are committed, and the script runs manually.
- Display names never come from the geometry: labels come from i18n (`map:provinces.<code>`).

## 3. Rendering architecture: patterns worth keeping

1. **Lazy everything.** `useNearViewport` → `lazy(VietnamMapImpl)` → `use(loadGeo())`. d3, topojson and the TopoJSON fetch stay out of the main bundle.
   Error boundary plus localized loading and error states.
2. **One pure function per size.** `computeFrame` turns `(geo, width, height)` into projection, path strings, insets and bounds. It is memoised, and React never recomputes geometry per frame.
   Guard: before the container is measured, compute from a nominal 800×800, because a 0×0 size gives NaN projections.
3. **Two layouts.**
   - Landscape (`w ≥ h`): fit the whole country including the archipelagos at their true position.
   - Portrait: fit the mainland only (polygons east of 110.5°E removed) and draw **Hoàng Sa and Trường Sa as framed insets in the sea**, the Vietnamese national-map convention.
     Inset boxes are placed by projecting lon/lat, so they follow the coast.
4. **Imperative camera, not React state.** `<g class="camera">` gets `translate() scale()` written by `MapCamera.apply()`, and it sets `--cam-k` on the `<svg>` so CSS can keep
   coast-wash strokes constant (`calc(12px / var(--cam-k))`). Province borders use `vector-effect: non-scaling-stroke`.
   Zoom is interpolated **geometrically** (`exp(lerp(log k))`), so it feels like a dolly and not a lurch. The camera frames into a **focus rect** (stage minus insets), which leaves room for a chapter panel.
5. **Screen-space overlay.** Labels, dewdrop pins and halos sit outside the camera group with `data-ax/data-ay` base coordinates, and a camera subscriber repositions them.
   They keep a constant size at any zoom, and text never scales.
6. **Three modes on one component:** `journey` (the driver owns the camera), `explore` (interactive, camera reset home on resize), `overview` (static).
7. **Accessibility done properly:** roving tabindex in north→south order (by centroid latitude), arrows/Home/End/Enter/Esc, `aria-pressed`, labels such as
   "Đà Nẵng, includes Hoàng Sa". Insets have `role="img"` with a full label. A separate focus-ring path is drawn on top. The tooltip follows the pointer or the focused path.
8. **Watercolor cheaply:** a radial-gradient sea, two wide translucent coastline strokes as pigment bleed, `color-mix()` fills for dish/active/hover states,
   and a copper underline under the ink coastline. No `feTurbulence` on the 34 paths.

## 4. Journey driver: different from the plan, and better

The plan (architecture §6.6) says "one ScrollTrigger per chapter with `scrub: 0.7`". v1 does this instead:

- **One** ScrollTrigger across the journey container. Each `[data-beat]` element holds while it fills the viewport, and the camera travels during the transit blocks between beats.
- Scroll position → one **fractional beat index** → `render(f)` drives everything from that single number: camera (`lerpCamera` with sine-in-out), DrawSVG progress per trail segment,
  older segments fading to 15%, and the active chapter (v1 also drove a latitude rail, which v2 drops).
- A smooth follow on `gsap.ticker` (`1 - exp(-dt/140)`) gives the scrub feel. It is fully reversible with no stuck states.
- Reduced motion: snap to the nearest beat with a 150 ms crossfade, and draw trails fully.
- Beat kinds: `intro`, `chapter`, `overview` (frames two stops plus both archipelagos), `finale`. `overview` is how the archipelagos join the story.

Recommendation: update architecture §6.6 to this single-driver model before building.

## 5. Things to change for v2

- **Sea leg.** v1 sends the long trail over the East Sea on Nam Định → Sài Gòn, with hand-set waypoints per layout. In v2 (no Huế; Pleiku dropped 2026-12-12) the long leg is Nam Định → Lái Thiêu, which passes the
  archipelagos. Decide which leg goes over the sea and re-tune `SEA_WAYPOINTS`.
- **Content model.** v1 has a separate "stop" and "style" (one stop can open several phở styles). v2 is one dish = one chapter (architecture §9.2), with Hà Nội hosting two.
  Keep the province → dishes lookup (`stopsByProvince`) for tooltips.
- **Dropped dish.** Quảng Ninh (22) is no longer a dish province. The build check still lists `22` as a required province, which is fine because all 34 are required anyway.
- **Size.** `VietnamMapImpl.tsx` is 518 lines. Split it into `SeaLayer`, `ProvinceLayer`, `ArchipelagoLayer`, `Overlay` and `ExploreControls` when rewriting.
- **Lint.** `type Archive` in v1 is a naming slip, so give it a clear name.

## 6. Order to read v1 when Phase 4 starts

1. `scripts/build-geo.sh` and `SOURCES.md`
2. `geo.ts` → `layout.ts`
3. `camera.ts` → `useMapCamera.ts`
4. `VietnamMapImpl.tsx` with `map.css`
5. `journey/chapters.ts` → `SteamTrail.tsx` → `JourneyDriver.tsx`

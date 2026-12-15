# Geo sources

| File | Built by | Source | Licence |
|---|---|---|---|
| `vn-34.topo.json` | `scripts/build-geo.sh` | [thanglequoc/vietnamese-provinces-database](https://github.com/thanglequoc/vietnamese-provinces-database) `json/geojson/<code>_<slug>/*.geojson`, pinned commit `8b78ba5118715e1fa81769286724db79346abf52` — 34 provincial units, post-1 July 2025 scheme (Resolution 202/2025/QH15) | MIT © 2021 Thang Le Quoc |
| `archipelagos.topo.json` | `scripts/build-geo.sh` | Same source: Quần đảo Hoàng Sa clipped from TP. Đà Nẵng (48), Quần đảo Trường Sa clipped from tỉnh Khánh Hòa (56) | MIT © 2021 Thang Le Quoc |
| `vn-height.png` + `vn-height.json`, `vn-height-sm.png` + `vn-height-sm.json` | `scripts/build-terrain.mjs` (`npm run terrain`) | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen / Tilezen terrarium PNG, zoom 8) — composed from SRTM, GMTED2010, ETOPO1 and others. Heights only (dev prototype `/dev/terrain`) | Open data; attribution required (below) |

The upstream geometry is derived from the *Vietnam Administrative Units Reference Map* (NXB Tài nguyên Môi trường và Bản đồ Việt Nam).

Required attribution (About page / footer):

> Ranh giới hành chính: thanglequoc/vietnamese-provinces-database (MIT), dựa trên Bản đồ hành chính Việt Nam — NXB TN-MT & Bản đồ VN.

## Processing

- `vn-34`: merge 34 files → `-explode` → `-simplify 8% weighted keep-shapes` → `-dissolve code` → `-clean`, quantization 1e5, `id` = official province code.
  Exploding first is required: `keep-shapes` only protects whole features, so without it small islands inside a province MultiPolygon (Bạch Long Vĩ, many Hoàng Sa / Trường Sa islets) were dropped.
- `archipelagos`: bbox clips (Hoàng Sa 110.8–113.2°E × 15.5–17.4°N; Trường Sa 111–118.5°E × 6–12.5°N) → explode → `-simplify 30% keep-shapes` → dissolve by `id`, quantization 1e6. Features: `hoang-sa` (parent `48`), `truong-sa` (parent `56`).
- The script fails loudly unless: 34 provinces; Hoàng Sa, Trường Sa, Côn Đảo, Phú Quốc, Bạch Long Vĩ, Cồn Cỏ and Lý Sơn are present in their province; and the archipelago layer keeps every source island polygon.
- Geometry names (e.g. "Khánh Hoà") are not used for display — labels come from i18n (`map:provinces.<code>`).

- `vn-height` (heightmap for the `/dev/terrain` prototype; format and grid are defined in `src/features/terrain/contract.ts`):
  - Downloads terrarium tiles z8 (x 200–212, y 110–124, 195 tiles; cached in `data/geo/raw/terrarium/`, gitignored; ≈ 0.0055°/px), decodes `R*256 + G + B/256 - 32768` m.
  - Bilinear resample from Web-Mercator tile pixels to a plain lon/lat grid: 102.0–118.5°E × 5.5–23.6°N at 0.0125°/px → 1320 × 1448, pixel centre `lon = west + (col+0.5)*deg`, `lat = north - (row+0.5)*deg`.
  - Negatives (sea, bathymetry) clamped to 0 m; rounded to whole metres; encoded `rg16` (`v = m + 32768`, R = v>>8, G = v&255, B = 0) as an 8-bit RGB PNG with no gAMA / iCCP / sRGB chunk (browsers give A = 255).
  - The script fails unless: 1320 × 1448; Fansipan > 2500 m; Hà Nội < 100 m; open sea (112°E, 14°N) = 0; the file maximum is Mount Kinabalu (Borneo lies inside the bbox's south-east corner; 3500–4100 m); the maximum north of 8°N is 2800–3300 m.
  - Trim (2026-12-15): pixels farther than 0.15° (≈ 16 km, square dilation) from any province polygon of `vn-34.topo.json` (Hoàng Sa / Trường Sa included) are stored as 0 m. The trim is a compression aid only: nothing outside the country is drawn, the land mask still comes from the TopoJSON. After the trim the file maximum is in Vietnam (checked: 2500–3300 m, north-west), Kinabalu is 0.
  - `vn-height-sm` (quality tier `low`, phones): same bbox and encoding at 0.025°/px (660 × 724), 2×2 mean of the trimmed full grid. Checked: Fansipan > 2200 m, Hà Nội < 100 m.
  - `FROM_PNG=1 npm run terrain` re-derives the trim and the small grid from the committed `vn-height.png` without the tiles (the tile cache can be very slow to read); re-trimming is idempotent.
  - Point-sampled at ~1.4 km the peaks are blunted: Fansipan (3143 m) reads ≈ 2700 m, Kinabalu (4095 m) ≈ 3830 m.
  - The DEM covers neighbouring countries and has no notion of borders. Coastline, land mask and all boundaries (Hoàng Sa, Trường Sa included) come **only** from the TopoJSON above; never derive outlines or a land mask from this file.

Required attribution for `vn-height` (Tilezen joerd [`docs/attribution.md`](https://github.com/tilezen/joerd/blob/master/docs/attribution.md), checked 2026-12-14, "Required attribution" block, verbatim):

```
* ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and
  funded under National Science Foundation awards 1043681, 1559691, and 1542736;
* Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017;
* Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM)
  Österreich;
* Canada terrain data contains information licensed under the Open Government
  Licence – Canada;
* Europe terrain data produced using Copernicus data and information funded by the
  European Union - EU-DEM layers;
* Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration
* Mexico terrain data source: INEGI, Continental relief, 2016;
* New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information New
  Zealand and the New Zealand Government (All rights reserved);
* Norway terrain data © Kartverket;
* United Kingdom terrain data © Environment Agency copyright and/or database right
  2015. All rights reserved;
* United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data
  courtesy of the U.S. Geological Survey.
```

For this bbox only the global sources contribute (SRTM, GMTED2010, ETOPO1). The doc says each project's licence is the user's responsibility to follow. If the terrain ships beyond the dev route, a short credit is likely enough: "Terrain data: SRTM and GMTED2010 courtesy of the U.S. Geological Survey; ETOPO1, U.S. National Oceanic and Atmospheric Administration; via AWS Terrain Tiles (Mapzen)". TODO: confirm that shortened credit before production use.

**Never** replace these with Natural Earth, world-atlas or HDX island geometry.

Output (2026-12-08 build): `vn-34.topo.json` 79 KB (28.5 KB gz), `archipelagos.topo.json` 19 KB (8.0 KB gz).
Output (2026-12-14 build): `vn-height.png` 821 KB, `vn-height.json` 0.3 KB.
Output (2026-12-15 build, trimmed): `vn-height.png` 318 KB, `vn-height-sm.png` 85 KB, JSON 0.3 KB each.

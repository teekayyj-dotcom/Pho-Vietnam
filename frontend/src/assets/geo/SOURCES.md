# Geo sources

| File | Built by | Source | Licence |
|---|---|---|---|
| `vn-34.topo.json` | `scripts/build-geo.sh` | [thanglequoc/vietnamese-provinces-database](https://github.com/thanglequoc/vietnamese-provinces-database) `json/geojson/<code>_<slug>/*.geojson`, pinned commit `8b78ba5118715e1fa81769286724db79346abf52` — 34 provincial units, post-1 July 2025 scheme (Resolution 202/2025/QH15) | MIT © 2021 Thang Le Quoc |
| `archipelagos.topo.json` | `scripts/build-geo.sh` | Same source: Quần đảo Hoàng Sa clipped from TP. Đà Nẵng (48), Quần đảo Trường Sa clipped from tỉnh Khánh Hòa (56) | MIT © 2021 Thang Le Quoc |

The upstream geometry is derived from the *Vietnam Administrative Units Reference Map* (NXB Tài nguyên Môi trường và Bản đồ Việt Nam).

Required attribution (About page / footer):

> Ranh giới hành chính: thanglequoc/vietnamese-provinces-database (MIT), dựa trên Bản đồ hành chính Việt Nam — NXB TN-MT & Bản đồ VN.

## Processing

- `vn-34`: merge 34 files → `-explode` → `-simplify 8% weighted keep-shapes` → `-dissolve code` → `-clean`, quantization 1e5, `id` = official province code.
  Exploding first is required: `keep-shapes` only protects whole features, so without it small islands inside a province MultiPolygon (Bạch Long Vĩ, many Hoàng Sa / Trường Sa islets) were dropped.
- `archipelagos`: bbox clips (Hoàng Sa 110.8–113.2°E × 15.5–17.4°N; Trường Sa 111–118.5°E × 6–12.5°N) → explode → `-simplify 30% keep-shapes` → dissolve by `id`, quantization 1e6. Features: `hoang-sa` (parent `48`), `truong-sa` (parent `56`).
- The script fails loudly unless: 34 provinces; Hoàng Sa, Trường Sa, Côn Đảo, Phú Quốc, Bạch Long Vĩ, Cồn Cỏ and Lý Sơn are present in their province; and the archipelago layer keeps every source island polygon.
- Geometry names (e.g. "Khánh Hoà") are not used for display — labels come from i18n (`map:provinces.<code>`).

**Never** replace these with Natural Earth, world-atlas or HDX island geometry.

Output (2026-12-08 build): `vn-34.topo.json` 79 KB (28.5 KB gz), `archipelagos.topo.json` 19 KB (8.0 KB gz).

#!/usr/bin/env bash
# Build the map's TopoJSON from the 34-province (post-1 July 2025) GeoJSON.
# See docs/architecture.md §6.2–6.3. Run manually; the outputs in src/assets/geo/ are committed.
#
#   bash scripts/build-geo.sh          # download (if missing) + build + verify
#   FORCE_DOWNLOAD=1 bash scripts/build-geo.sh
#
# Source: thanglequoc/vietnamese-provinces-database (MIT), pinned to a commit so builds are reproducible.
# NEVER swap in Natural Earth / world-atlas / HDX island geometry (Hoàng Sa & Trường Sa must be Vietnamese).
set -euo pipefail
cd "$(dirname "$0")/.."

COMMIT=8b78ba5118715e1fa81769286724db79346abf52
SRC="https://raw.githubusercontent.com/thanglequoc/vietnamese-provinces-database/$COMMIT/json/geojson"
RAW=data/geo/raw
OUT=src/assets/geo
mkdir -p "$RAW" "$OUT"

PROVS="01_ha_noi 04_cao_bang 08_tuyen_quang 11_dien_bien 12_lai_chau 14_son_la 15_lao_cai 19_thai_nguyen
20_lang_son 22_quang_ninh 24_bac_ninh 25_phu_tho 31_hai_phong 33_hung_yen 37_ninh_binh 38_thanh_hoa 40_nghe_an
42_ha_tinh 44_quang_tri 46_hue 48_da_nang 51_quang_ngai 52_gia_lai 56_khanh_hoa 66_dak_lak 68_lam_dong 75_dong_nai
79_ho_chi_minh 80_tay_ninh 82_dong_thap 86_vinh_long 91_an_giang 92_can_tho 96_ca_mau"

echo "→ downloading 34 province files @ ${COMMIT:0:7}"
for p in $PROVS; do
  if [ -n "${FORCE_DOWNLOAD:-}" ] || [ ! -s "$RAW/$p.geojson" ]; then
    curl -fsSL -o "$RAW/$p.geojson" "$SRC/$p/$p.geojson"
  fi
done
echo "$COMMIT" > "$RAW/COMMIT"

# 1) All 34 provinces. The islands stay inside Đà Nẵng (Hoàng Sa) and Khánh Hòa (Trường Sa) geometries.
#    keep-shapes only protects whole *features*, not the parts of a MultiPolygon — with the architecture's
#    original one-liner Bạch Long Vĩ and most small islands were dropped. So: explode every island into its
#    own feature, simplify with keep-shapes, then dissolve back to one feature per province.
echo "→ building $OUT/vn-34.topo.json"
npx mapshaper -i "$RAW"/*.geojson combine-files \
  -merge-layers name=provinces force \
  -each 'slug=codeName.replace(/_/g,"-")' \
  -filter-fields code,slug,name,nameEn \
  -explode \
  -simplify 8% weighted keep-shapes \
  -dissolve code copy-fields=slug,name,nameEn \
  -clean \
  -o format=topojson quantization=1e5 id-field=code "$OUT/vn-34.topo.json"

# 2) Higher-detail archipelago layer for insets / emphasis.
echo "→ building $OUT/archipelagos.topo.json"
TMP="$RAW/tmp"; mkdir -p "$TMP"
npx mapshaper -i "$RAW/48_da_nang.geojson"   -clip bbox=110.8,15.5,113.2,17.4 \
  -each 'id="hoang-sa",parent="48"'  -filter-fields id,parent -o "$TMP/hs.geojson"
npx mapshaper -i "$RAW/56_khanh_hoa.geojson" -clip bbox=111,6,118.5,12.5 \
  -each 'id="truong-sa",parent="56"' -filter-fields id,parent -o "$TMP/ts.geojson"
npx mapshaper -i "$TMP/hs.geojson" "$TMP/ts.geojson" combine-files \
  -merge-layers name=archipelagos \
  -explode \
  -simplify 30% keep-shapes \
  -dissolve id copy-fields=parent \
  -o format=topojson quantization=1e6 id-field=id "$OUT/archipelagos.topo.json"

# 3) Verify — fail loudly if any island group did not survive.
echo "→ verifying outputs"
node --input-type=module - "$OUT/vn-34.topo.json" "$OUT/archipelagos.topo.json" <<'JS'
import { readFileSync } from 'node:fs'
import { feature } from 'topojson-client'

const [provPath, archPath] = process.argv.slice(2)
const load = (p) => JSON.parse(readFileSync(p, 'utf8'))
const fail = (msg) => { console.error(`✗ GEO CHECK FAILED: ${msg}`); process.exit(1) }

/** All rings' points of a (Multi)Polygon feature. */
function points(f) {
  const g = f.geometry
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
  return polys.flat(2)
}
const inBox = (pts, [x0, y0, x1, y1]) => pts.some(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)

const provTopo = load(provPath)
const provs = feature(provTopo, provTopo.objects.provinces).features
if (provs.length !== 34) fail(`expected 34 provinces, got ${provs.length}`)
const byCode = new Map(provs.map((f) => [String(f.id), f]))
for (const code of ['01', '04', '08', '22', '37', '46', '48', '52', '56', '79']) {
  if (!byCode.has(code)) fail(`province ${code} missing`)
}

// [label, province code, bbox lonMin, latMin, lonMax, latMax]
const islands = [
  ['Hoàng Sa (Đà Nẵng)',    '48', [111.0, 15.6, 113.0, 17.2]],
  ['Trường Sa (Khánh Hòa)', '56', [111.5, 6.5, 117.9, 11.6]],
  ['Côn Đảo (TP. HCM)',     '79', [106.4, 8.5, 106.8, 8.85]],
  ['Phú Quốc (An Giang)',   '91', [103.8, 9.9, 104.2, 10.5]],
  ['Bạch Long Vĩ (Hải Phòng)', '31', [107.6, 20.05, 107.8, 20.2]],
  ['Cồn Cỏ (Quảng Trị)',    '44', [107.3, 17.1, 107.4, 17.2]],
  ['Lý Sơn (Quảng Ngãi)',   '51', [109.0, 15.3, 109.2, 15.45]],
]
for (const [label, code, box] of islands) {
  if (!inBox(points(byCode.get(code)), box)) fail(`${label} not found in province ${code} within ${box}`)
  console.log(`  ✓ ${label}`)
}

const archTopo = load(archPath)
const arch = feature(archTopo, archTopo.objects.archipelagos).features
const hs = arch.find((f) => f.id === 'hoang-sa')
const ts = arch.find((f) => f.id === 'truong-sa')
if (!hs || !inBox(points(hs), islands[0][2])) fail('archipelagos.topo.json: Hoàng Sa missing')
if (!ts || !inBox(points(ts), islands[1][2])) fail('archipelagos.topo.json: Trường Sa missing')
const count = (f) => (f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates.length : 1)
// Every island polygon in the source must survive (raw part counts inside the clip boxes).
const rawParts = (file, box) => {
  const g = JSON.parse(readFileSync(file, 'utf8')).features[0].geometry
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
  return polys.filter((p) => inBox(p[0], box)).length
}
const rawDir = provPath.replace(/src\/assets\/geo\/.*$/, 'data/geo/raw')
const hsRaw = rawParts(`${rawDir}/48_da_nang.geojson`, [110.8, 15.5, 113.2, 17.4])
const tsRaw = rawParts(`${rawDir}/56_khanh_hoa.geojson`, [111, 6, 118.5, 12.5])
if (count(hs) < hsRaw) fail(`Hoàng Sa lost islands in simplification: ${count(hs)}/${hsRaw}`)
if (count(ts) < tsRaw) fail(`Trường Sa lost islands in simplification: ${count(ts)}/${tsRaw}`)
console.log(`  ✓ archipelagos layer: Hoàng Sa ${count(hs)} polygons, Trường Sa ${count(ts)} polygons`)
console.log(`  ✓ 34 provinces; Đà Nẵng has ${count(byCode.get('48'))} polygons, Khánh Hòa ${count(byCode.get('56'))}`)
JS

rm -rf "$TMP"
ls -l "$OUT"/*.topo.json
for f in "$OUT"/*.topo.json; do printf '%s gz: %s bytes\n' "$f" "$(gzip -9c "$f" | wc -c | tr -d ' ')"; done
echo "✓ geo build OK"

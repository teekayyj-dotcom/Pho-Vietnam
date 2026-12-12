# Content brief

The client's brief for content, languages, visual direction and guardrails, recorded as received (2026-12-08). Vietnamese originals are kept, with English added.
Implementation details live in [architecture.md](./architecture.md) (§5 i18n, §7.5 steam motion, §8 design system, §9 content model and guardrails) and
[implementation-plan.md](./implementation-plan.md).

## 1. Main content: phở dishes

The main content is **phở dishes** (*các món phở*). There are **9 dishes**, fixed by the client's list on 2026-12-12: Phở Tráng Kìm (*phở tráng tay*), Phở Hà Nội, Phở gà, Phở tái lăn, Phở xào, Phở cuốn, Phở Nam Định, Phở chay, Phở Sài Gòn. **Phở vịt quay Cao Bằng and Phở khô Pleiku were dropped** on 2026-12-12; **Phở tái lăn and Phở xào were added** the same day (both Hà Nội; not in the client's book). **Phở Huế was dropped** on 2026-12-12 (no sources, not in the client's book). Phở hải sản Quảng Ninh / Hạ Long (seafood phở) was **dropped from the whole site** on 2026-12-12, including every passage about it in the client's book text (pp. 03, 05–06 examples, 09, station 06). **Phở chay** (vegetarian phở) was **added** on 2026-12-12, placed at Lái Thiêu (research: [content-flow.md](./content-flow.md) §3).

| # | Dish (Vietnamese original) | English description | Place in brief | Province after 1 Jul 2025 (code) | Status |
|---|---|---|---|---|---|
| 1 | **Phở Tráng Kìm** (Hà Giang, *tráng bánh tay*) | Tráng Kìm phở with hand-poured, hand-steamed rice sheets | Tráng Kìm, Hà Giang | **Tuyên Quang (08)**: Hà Giang merged into Tuyên Quang | confirmed |
| 2 | **Phở Hà Nội** | Hà Nội phở | Hà Nội | Hà Nội (01) | confirmed |
| 3 | **Phở gà** | chicken phở: clear chicken broth, shredded chicken, lime leaves | Hà Nội | Hà Nội (01) | added 2026-12-12, text pending |
| 4 | **Phở tái lăn** | beef tossed quickly in a hot pan with garlic, then laid into the broth | Hà Nội | Hà Nội (01) | added 2026-12-12, text pending |
| 5 | **Phở xào** | stir-fried rice noodles with beef and vegetables, no broth | Hà Nội | Hà Nội (01) | added 2026-12-12, text pending |
| 6 | **Phở cuốn Trúc Bạch** (Hà Nội) | rolled phở of the Trúc Bạch area | Trúc Bạch, Hà Nội | Hà Nội (01) | confirmed |
| 7 | **Phở Nam Định** | Nam Định phở | Nam Định | **Ninh Bình (37)**: Nam Định merged into Ninh Bình | confirmed |
| 8 | **Phở chay Lái Thiêu** | vegetarian phở: clear vegetable-and-mushroom broth, fried tofu skin, vegetarian chả | Lái Thiêu (former Thuận An, Bình Dương) | **TP. Hồ Chí Minh (79)**: Bình Dương merged into TP.HCM; now *phường Lái Thiêu* (Resolution 1685/NQ-UBTVQH15) | added 2026-12-12, sources to strengthen |
| 9 | **Phở Sài Gòn** | Sài Gòn phở | Sài Gòn / TP. Hồ Chí Minh | TP. Hồ Chí Minh (79) | confirmed |

The province mapping was verified on 2026-12-08 against two 34-province datasets (see architecture §9.1). Still open: the post-2025 commune name for Tráng Kìm and the ward name for Trúc Bạch. District level was abolished and communes and wards were reorganised in 2025.

**Asset status:** the **identity has arrived** (2026-12-12, see §3 and architecture §8): `docs/source/GUI LONG_PHO_NHAN DIEN sửa 12-11.ai`. Text, photos, dish illustrations and logo SVGs do not exist yet, so those ship with placeholders first (implementation plan, Phase 2b). **Photos (2026-12-12):** the chef photo and 9 phở photos (`docs/source/person/`, `docs/source/pho_img/`) are cleared for use; mapping and review in [content-flow.md](./content-flow.md) §2b.

## 2. Languages

- The **logo lockup** uses **English as the primary language**, with **Thai** and **Vietnamese** alongside it.
- The website will **provisionally support all three: `en`, `th`, `vi`**. This replaces the earlier vi/th-only plan. The first-visit language gate offers three choices (English · ภาษาไทย · Tiếng Việt), and the choice is persisted and can be switched later.

## 3. Visual requirements

| Original intent (Vietnamese terms where given) | English |
|---|---|
| Tinh tế, nhất quán, giàu thông tin. Không lòe loẹt nhưng không u tối | Refined, consistent, informative. **Not flashy, but not gloomy** |
| **Ngũ hành** | The **five elements** (Kim, Mộc, Thủy, Hỏa, Thổ: metal, wood, water, fire, earth) as the organising motif |
| **Giọt sương** | **Dewdrops** |
| **Nồi nước dùng** | **The broth pot** |
| **Làn hơi hương vị đi qua các miền di sản** | **Flavour steam drifting through the heritage regions** (the core visual narrative) |
| **Hơi nước** màu trắng ấm | **Warm-white steam** |

### Official identity (replaces the moodboard)

Source: `docs/source/GUI LONG_PHO_NHAN DIEN sửa 12-11.ai`, exports in `docs/references/Assest/1x/`. Full description and tokens: architecture §8.

- **Event**: PHỞ Việt Nam: A Heritage Journey (*Hành trình di sản*), Bangkok, 22–23/12/2026.
- **Organisers**: Cục Ngoại vụ và Ngoại giao Văn hóa, Bộ Ngoại giao (Department of External Affairs and Cultural Diplomacy, Ministry of Foreign Affairs of Viet Nam) and Đại sứ quán nước CHXHCN Việt Nam tại Thái Lan (Embassy of the S.R. of Vietnam in Thailand).
- **Look**: deep teal radial gradients, a metallic gold-to-cream logo, a sand-gold gradient backdrop, plum accents, flowing ribbon waves with fine white threads, a white line-art phở bowl, a plum heritage-landscape silhouette.
- **Palette**: `teal #007D7F`, `teal-deep #0D535F`, `gold #DDC681`, `gold-pale #F1E6C0`, `sand-gold #D5A559`, `sand #E7C89F`, `plum #A32355`, `plum-deep #7E204D`, `ink #0B3540`, `cream #FBF5EA` (architecture §8.2).

The earlier watercolor moodboard (`theme-moodboard-01.jpg`: cream paper, jade wash, rice husk, copper pot, terracotta splatter) is **retired**. The brief's intent in the table above still applies:
refined, not flashy, not gloomy, silky steam.

## 4. Guardrails (mandatory)

| # | Rule | Applies to | Enforcement |
|---|---|---|---|
| G1 | Use **steam** (*hơi nước* · ไอน้ำ). **Never** use the image or the word **"smoke"** (*khói* · ควัน) in any language | text, alt text, illustrations, animation | `check:content` lint + asset review |
| G2 | **No bamboo** (*cây tre, tre trúc* · ไผ่ · bamboo) | illustrations, decorative motifs, text | asset review + lint (allowlists the proper noun "Trúc Bạch") |
| G3 | When depicting **Bangkok**: **no religious or royal symbols** | illustrations, photos, icons | asset review (`review.noReligiousRoyalSymbols`) |
| G4 | **Never claim phở is "UNESCO heritage"** | all text in all languages | lint: "UNESCO" only in the approved key `heritage.unescoDossier` |
| G5 | Correct heritage status: **Phở Hà Nội and Phở Nam Định are national intangible cultural heritage of Vietnam** (*di sản văn hóa phi vật thể quốc gia*), source: *Nhân Dân*. **A UNESCO dossier is being prepared** (*đang lập hồ sơ UNESCO*) | heritage copy | exact approved wording, sourced in `docs/content-sources.md` |
| G6 | (Project-wide, from the original brief) Hoàng Sa and Trường Sa always shown and labelled as Vietnamese, in every language. Use Biển Đông / East Sea | map, labels | map acceptance criteria + lint |

### Approved heritage wording (to be finalised by translators)

| | en | vi | th |
|---|---|---|---|
| Status | Phở Hà Nội and Phở Nam Định are listed as national intangible cultural heritage of Vietnam. | Phở Hà Nội và Phở Nam Định là di sản văn hóa phi vật thể quốc gia. | *(translator)* |
| UNESCO | A dossier for UNESCO is being prepared. | Hồ sơ đề nghị UNESCO đang được xây dựng. | *(translator)* |

## 5. Open questions for the client

1. Logo: SVG files for all five variants, clear space and minimum size. Fonts arrived 2026-12-12 (architecture §5.3), but the serif used for "A HERITAGE JOURNEY" is not among them: which font is it? The supplied Great Vibes file is an old version without Vietnamese: please re-check any Vietnamese text set with it in the artwork. The identity lockup is **EN + VI only**: is a Thai version planned, or does Thai appear only in the site UI? May the organiser block (national emblem + names) appear on the website?
2. Illustrator: commissioned or in-house, and the number of illustrations per dish.
3. Is the English language final or provisional, and should the default for unknown browsers be English?
4. **Phở gà** is not in the book: please send its text and sources. Until then the site shows a neutral sensory description with no historical claims (content-flow §2, chapter 4).

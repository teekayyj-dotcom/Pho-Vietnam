# Content flow

The order of the landing page and the text that fills each step, mapped to the client's book text
(`docs/source/01_Sach_anh_Pho_Viet_Nam_v07 (van ban trich xuat).txt`, cited as "book p.NN"). Proposal of 2026-12-12, **nothing built**.
How the book is built: [book-flow-research.md](./book-flow-research.md). Visual system: architecture §8 (identity).

Phở Huế was dropped on 2026-12-12.

Rules for all copy: Vietnamese is the editorial source, and English and Thai are translated from it. The guardrails in content-brief §4 apply (steam, never smoke; no bamboo; no UNESCO claim).
The book text was scanned for banned terms on 2026-12-12 and is clean. **Nothing about Phở hải sản Hạ Long is used.**

## 1. Overview

```mermaid
flowchart TB
  A[0 · Language gate] --> B[1 · Hero<br/>teal stage]
  B --> C[2 · Closed book<br/>three.js cover]
  C --> D[3 · Spread 1<br/>Lời chào]
  D --> E[4 · Spread 2<br/>bridge + map page]
  E --> F[5 · Map journey<br/>9 dishes, north → south<br/>ends in free exploration]
  F --> G[6 · Chef Quân<br/>5-finger method]
  G --> H[7 · Phở follows the Vietnamese<br/>diaspora interlude]
  H --> I[8 · Seven flavours<br/>pinned statement]
  I --> K[10 · Bangkok<br/>event]
  K --> L[11 · Outro<br/>heritage · thanks · book closes · sources]
```

| # | Section | Look | Purpose | Content source | Status |
|---|---|---|---|---|---|
| 0 | Language gate | teal stage | choose en / th / vi | UI strings | ready to write |
| 1 | Hero | teal stage | identity, event, invitation to scroll | logo, event line | ready (logo PNG interim) |
| 2 | Closed book | three.js on cream | the "object": a souvenir book | cover (§2 below) | **title and byline to confirm, chef photo not cleared** |
| 3 | Spread 1 | DOM pages, cream | welcome | book p.01 *Lời chào* | ready |
| 4 | Spread 2 | DOM pages, cream | bridge into the journey | book p.02, p.08 | ready |
| 5 | Map journey | live SVG map | the 9 dishes, then free exploration as the finale | book pp.02, 04, 10–14 + research | `story` drafted 2026-12-12. **Phở gà text from the client**; Phở chay needs a stronger source |
| 6 | Chef Quân | teal stage | the craft | book pp.05–06 | **needs a version without the Hạ Long examples** |
| 7 | Diaspora | cream | phở around the world | book p.07 | ready (optional section) |
| 8 | Seven flavours | teal stage | the emotional peak | book p.08 | ready |
| 9 | ~~Explore~~ | | merged into step 5 as its finale (2026-12-12) | | removed |
| 10 | Bangkok | sand gradient | the event | book p.09 last paragraph, p.17 | **venue not cleared for publication** |
| 11 | Outro | cream → book closes | heritage, thanks, credits | book pp.19–20, back cover | ready |

## 2. Step by step

### 0 · Language gate
"Hello · สวัสดี · Xin chào", then three choices: English · ภาษาไทย · Tiếng Việt. The choice is remembered (architecture §5.1).

### 1 · Hero (teal stage)
- Gold logo **PHỞ Việt Nam · A Heritage Journey** (*Hành trình di sản*). Ribbon waves, a line-art phở bowl, silky steam.
- Event line: **Bangkok, 22–23/12/2026**.
- Scroll cue. The steam from the bowl drifts down and leads the eye to the book.

### 2 · Closed book (three.js)
The book lies on the cream page and turns toward the visitor as they scroll. Front cover:

| Cover element | Text | Note |
|---|---|---|
| Title | **Phở – Hành trình di sản** *(to confirm vs "Phở Việt Nam – Hành trình di sản")* | Logo artwork, localized subtitle (en "A Heritage Journey") |
| Byline | **Chef Quân** (Nguyễn Thường Quân) + photo | Wording to confirm. **Photo cleared 2026-12-12** (§2b) |
| Kind | Sách ảnh lưu niệm · *Souvenir photo book* | small caps |
| Place / date | Bangkok, 22–23/12/2026 | |
| Organisers | Cục Ngoại vụ và Ngoại giao Văn hóa, Bộ Ngoại giao · Đại sứ quán Việt Nam tại Thái Lan, with emblems | **only if approved, client artwork only** |

Buttons: **Open the book** / **Skip to the map** (keyboard and impatient visitors).

### 3 · Spread 1: the cover opens
- **Left page (inside front cover):** the title again (book "Bìa trong trước") and a vertical photo of a freshly served bowl (book photo A01, placeholder until it arrives).
- **Right page: *Lời chào*** (book p.01), in full: *"Kính thưa quý vị, Xin mời quý vị bắt đầu hành trình bằng một thìa nước dùng, một sợi bánh phở hoặc một miếng phở cuốn…"* ending on the programme message
  **"Phở – Hành trình di sản."**

### 4 · Spread 2: the page turns
- **Left page:** two short lines.
  - *"Đôi khi, phở là Việt Nam. Và đôi khi, Việt Nam cũng là phở."* (book p.02)
  - *"Phở là ký ức. Theo chân phở, ta đi qua những miền di sản của Việt Nam, mỗi miền một hương vị, một câu chuyện riêng."* (book p.08)
- **Right page:** the map of Vietnam printed on the page, with the dish provinces faintly washed and both archipelagos shown.
- Scrolling on: the book lies flat, the camera moves into the right page, and the printed map becomes the live map (book-flow-research §4).

### 5 · Map journey: 9 chapters, north → south
Each chapter uses the same template (keys in `frontend/src/content/locales/{en,th,vi}/dishes.json`):
1. Number and `name`, `place` with the merger note (e.g. "Nam Định, now part of Ninh Bình").
2. `summary`: a one-line lead, the tasting tip where the book has one (pp.10–14).
3. `story`: one paragraph of about 50–85 words, shown in the chapter panel while the camera sits on the dish. Drafted in vi on 2026-12-12 from the book text and §3; en and th are drafts for the translator.
   `photoAlt`: plain-text alt for the dish photo (no `<vi>` markup: an alt attribute cannot carry a language run).
4. Info panel: **broth · noodles · served with · how to enjoy · heritage** (only where true).
5. One illustration (line art, placeholder first) and the source line.

Between chapters, a **transit**: the steam trail draws from one dish to the next, with the distance in km (computed). On **Nam Định → Lái Thiêu**, the long leg down the whole coast, the camera pulls back to frame **Hoàng Sa and Trường Sa**.

**City clusters (decided 2026-12-12).** Chapters 2–6 (Phở Hà Nội, Phở gà, Phở tái lăn, Phở xào, Phở cuốn Trúc Bạch) hold the camera on Hà Nội, framed on the five dish anchors: only the active pin and the panel content change, with no transit between them.
Chapters 8–9 (Phở chay Lái Thiêu, Phở Sài Gòn) do the same on TP. Hồ Chí Minh.

**Client text received 2026-12-13** for Phở bò Hà Nội, Phở bò Nam Định, Phở tráng tay (Tráng Kìm) and Phở Sài Gòn: each a name, a one-line `tagline` and a paragraph, used verbatim in vi as `story` (en/th are drafts for the translator). The display names changed to *Phở bò Hà Nội*, *Phở bò Nam Định* and *Phở tráng tay*. The other five dishes have no `tagline` yet.

| # | Dish | Province (code) | Text from the book | Gap to fill |
|---|---|---|---|---|
| 1 | Phở Tráng Kìm | Tuyên Quang (08) | p.04: black-chicken phở, wild pepper, cardamom, mắc khén, noodles from the Dáy people's upland rice. Photo caption A19 | Post-2025 commune name |
| 2 | Phở Hà Nội | Hà Nội (01) | p.02 (the sound of bowls, the first spoonful before any seasoning), p.10 tasting tip "Nếm nước dùng trước" | Heritage line (exact wording, architecture §9.3) |
| 3 | Phở gà | Hà Nội (01) | Not in the book | Added 2026-12-12. **Text pending from the client**: the current `story` is a neutral sensory placeholder (clear broth, shredded chicken, lime leaf), no history claims (photo: `Phoga.jpg`) |
| 4 | Phở tái lăn | Hà Nội (01) | Not in the book | Added 2026-12-12. **Text pending from the client**: neutral description of the technique (beef tossed in a hot pan with garlic, laid into the broth), no history claims (photo: `Photailan.jpg`) |
| 5 | Phở xào | Hà Nội (01) | Not in the book | Added 2026-12-12. **Text pending from the client**: neutral description (stir-fried noodles with beef and vegetables, no broth), no history claims (photo: `Phoxao.jpg`) |
| 6 | Phở cuốn Trúc Bạch | Hà Nội (01) | p.04 (Ngũ Xã: the whole sheet wraps the filling), p.14 tasting tip | Current ward name |
| 7 | Phở Nam Định | Ninh Bình (37) | p.02 (Vân Cù village, Mr Vũ Văn Đê, thin, soft and chewy noodles, 2024 national heritage listing), p.11 "Câu chuyện của người giữ nghề" | Heritage line |
| 8 | Phở chay Lái Thiêu | TP.HCM (79) | p.13: "a pause in the journey", taste the broth on its own first | Research in §3, a stronger source wanted |
| 9 | Phở Sài Gòn | TP.HCM (79) | p.02 (herbs and seasoning on the table, the diner completes the bowl), p.12 tasting tip | |

The journey ends on Sài Gòn. The camera pulls back to the whole country, archipelagos included, and the map becomes interactive: **free exploration is the journey's finale**
(hover, focus or tap any of the 34 provinces; the 7 dish provinces are highlighted and selecting one opens its dish card). It replaces the separate Explore section (old step 9), which duplicated the map.

### 6 · Chef Quân: the 5-finger method (teal stage)
Book pp.05–06: the chef teaches with five fingers, each one a thing to watch:

| Finger | Theme |
|---|---|
| Ngón cái (thumb) | Choosing the ingredients |
| Ngón trỏ (index) | Simmering the broth |
| Ngón giữa (middle) | Building the phở aroma (charred onion and ginger, cinnamon, star anise, cardamom) |
| Ngón áp út (ring) | Condiments on the side |
| Ngón út (little) | Serving temperature |

Visual: a line-art hand. Each finger lights up as you scroll and its text appears. **Blocker:** the book's text for each finger uses the Hạ Long bowl as its example.
We need a general version from the chef, or we shorten each finger to its generic first sentences (for example the ring finger: *"Tôi nếm một thìa nguyên vị rồi mới thử từng thứ dự kiến dọn kèm."*).

### 7 · Phở follows the Vietnamese (optional interlude)
Book p.07: Paris, London, New York, Toronto, Beijing, Shanghai, Tokyo, Seoul, Luxembourg, Geneva, Zurich… City names drift past like steam, ending on *"…đã thấy như được về gần nhà một chút."*
Optional: cut it if time is short.

### 8 · Seven flavours (teal stage, pinned statement)
Book p.08, second paragraph: salty, sweet, sour, spicy, bitter; the sixth is *ngon* (delicious); the seventh, over all of them, is *vị Việt*, the soul of Vietnam.
Revealed word by word (SplitText; Thai via `Intl.Segmenter`). This is the emotional peak, just before Bangkok.

### 9 · Explore the map (merged into step 5)
Removed as a separate section on 2026-12-12: free exploration is now the finale of the map journey (step 5). The header's map link points to `#journey`.

### 10 · Bangkok
- Book p.09, last paragraph only: *"Một cái tên thật giản dị. Chỉ một tiếng thôi, phở… Ở Bangkok hôm nay, câu chuyện ấy lại bắt đầu khi một người nâng thìa nước dùng đầu tiên lên."*
- Event: Bangkok, 22–23/12/2026. **Venue and address only once cleared** (book p.17 marks them pending).
- Imagery: no religious or royal symbols for Bangkok (guardrail G3).

### 11 · Outro
1. Heritage note, exact wording (architecture §9.3): Phở Hà Nội and Phở Nam Định are national intangible cultural heritage. A UNESCO dossier is being prepared.
2. *Lời cảm ơn* (book p.19), shortened.
3. **The book closes** on the back cover: *"Một kỷ niệm về phở Việt Nam."* (three.js again, in reverse).
4. Sources and credits (book p.20 without the Hạ Long entries) + map data attribution + organisers (if approved).

## 2b. Photos (cleared for publication 2026-12-12)

The client confirmed that everything in `docs/source/person/` and `docs/source/pho_img/` may be used on the site.
The chef photo replaces the empty frame on the book cover, and the cover byline photo is no longer blocked.

| File | Use | Notes |
|---|---|---|
| `person/ChefQuan.jpg` (745×745) | Book cover byline photo; Chef section | Copied to `frontend/src/assets/people/chef-quan.jpg` |
| `pho_img/Phohanoi.jpg` | Chapter 2, Phở Hà Nội | |
| `pho_img/Phocuon.jpg` | Chapter 6, Phở cuốn Trúc Bạch | |
| `pho_img/Phonamdinh.jpg` | Chapter 7, Phở Nam Định | |
| `pho_img/Phochay.jpg` (800×529, smaller) | Chapter 8, Phở chay Lái Thiêu | Studio shot, different look from the others; low resolution |
| `pho_img/Phosaigon.jpg` | Chapter 9, Phở Sài Gòn | |
| `pho_img/Photrangtay.jpg` | Chapter 1, Phở Tráng Kìm | Confirmed by the client 2026-12-12 ("phở tráng tay" is Phở Tráng Kìm) |
| `pho_img/Phoga.jpg` | Chapter 3, Phở gà | |
| `pho_img/Photailan.jpg` | Chapter 4, Phở tái lăn | The name is *tái lăn*, not *Thái Lan*; the photo shows garlic-tossed beef in broth |
| `pho_img/Phoxao.jpg` | Chapter 5, Phở xào | Stir-fried phở on a plate |
| — | Bangkok section | **No photo yet** (Photailan was phở tái lăn, not Thailand) |

Asset review (2026-12-12, guardrails G1–G3): no smoke-like imagery, no religious or royal symbols. The woven baskets in some backgrounds were raised and the client does not consider them an issue.
Processing before use: resize to 640/1024/1600 px and export AVIF/WebP (implementation plan, Phase 2b). The originals stay in `docs/source/`.

## 3. Research: Phở chay (added 2026-12-12)

**What it is.** Phở with a broth simmered only from vegetables and mushrooms: daikon, chayote, carrot, sweetcorn, shiitake, sometimes dried pomelo peel or jujube. It uses no MSG and no strong spices,
so the broth stays clear with a sweet finish. Served with golden fried tofu skin, vegetarian chả and stir-fried straw mushrooms, plus bean sprouts, Thai basil, ngò om and lime, and a mild vegetarian satế on the table.
Source: VnExpress, "Phở chay trăm năm ở Lái Thiêu", 29/4/2025 (a reader's contribution by Hoàng Hiệp, a Lái Thiêu resident).

**Why Lái Thiêu.** The article ties phở chay to Lái Thiêu's two century-old markets (chợ Lái Thiêu, chợ Búng), with long-running shops along Cách Mạng Tháng Tám street. They serve people in religious life,
workers, people going to worship, and anyone wanting a light meal. *"Không ai biết phở chay ra đời từ khi nào"*: the "hundred years" in the title is the markets' age, not a dated founding.
After 1 July 2025 the place is **phường Lái Thiêu, TP. Hồ Chí Minh (79)** (formed from Bình Nhâm, the old Lái Thiêu ward and part of Vĩnh Phú; Resolution 1685/NQ-UBTVQH15).

**Wider context.** General sources tie vegetarian phở to Buddhist vegetarian practice: it is often eaten on the 1st and 15th of the lunar month, and Huế is known as the centre of Buddhist vegetarian cuisine.
These sources are mostly recipe and lifestyle pages, so **do not state an origin or a date as fact**.

**How it fits the site.** The book frames it as *"một khoảng dừng trong hành trình"* (a pause in the journey). It sits just north of Sài Gòn, so it is chapter 8, a quiet beat before the finale.

**Copy rules.**
- Say "Lái Thiêu (formerly Bình Dương, now TP. Hồ Chí Minh)".
- No founding year and no "hundred-year-old shop" claim.
- No shop names unless the client approves (they are businesses).
- Illustrate the ingredients (vegetables, mushrooms, tofu skin), not pagodas or monks: this keeps it clear of religious imagery for the Thai audience too.
- Better sources wanted (local press, Sở Văn hóa TP.HCM / former Bình Dương).

## 4. Still open

1. Cover title and byline wording (chef photo cleared 2026-12-12).
2. Organisers and emblems on the web: allowed?
3. **Chef Quân's 5 fingers:** a general version without the Hạ Long examples.
4. Bangkok venue: cleared for publication?
5. Keep the diaspora interlude (§7)?
6. Deadline before 22/12/2026?
7. **Phở gà:** the client's text and sources (the site shows a neutral placeholder).
8. **Phở tái lăn and Phở xào:** the client's text and sources (added 2026-12-12, not in the book; the site shows neutral descriptions).
9. A photo for the Bangkok section.

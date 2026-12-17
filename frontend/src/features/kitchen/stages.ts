/*
 * The kitchen section's layout (approved canvas "Phở — Công đoạn nấu", 2026-12-15).
 *
 * Desktop (horizontal strip): every box is in design pixels of a 900 px tall screen, exactly as on the canvas;
 * kitchen.css multiplies them by `--u` (= 100svh / 900), so the whole strip scales with the viewport height.
 * Phones, tablets and reduced motion (stacked): items flow in array order (= reading order) through a two-column
 * grid; `m.span` is the columns an item takes, `m.aspect` its media frame.
 *
 * Media without a source yet (`videoId` / `photo` unset) render as a placeholder frame; `note` says what to shoot
 * and shows on that frame in dev builds only. A video slot with a `photo` shows the photo until its clip exists.
 *
 * Kitchen photos: the client's picks (2026-12-18 list) from docs/references/Assest/[204] PHỞ VN - Ảnh & Video Web-1/
 * 5 bước/, exported to R2 as `kitchen/s<step>-<subject>-<DSCF number>`.
 */
import { dishPhotos, hostedPhoto, type DishPhoto } from "@/content/dishPhotos";
import { VIDEOS } from "@/content/videos";

/**
 * A shot from the kitchen shoot, exported at 640 / 1024 / 1600 px wide. `height` is the 1600 file's: 1067 for the
 * 3:2 landscape frames (6240 × 4160 sources), 2400 for a portrait one.
 */
const shot = (name: string, height = 1067) =>
  hostedPhoto(`kitchen/${name}`, [640, 1024, 1600], height);

export const STAGE_IDS = [
  "ingredients",
  "broth",
  "aroma",
  "noodles",
  "serving",
] as const;
export type StageId = (typeof STAGE_IDS)[number];

/** Panel background. `dark` panels carry the teal "stage" header theme. */
export type PanelTone = "cream" | "sand" | "teal" | "night";
export const DARK_TONES: ReadonlySet<PanelTone> = new Set(["teal", "night"]);

/** Entrance when the item scrolls in: text rises, large media wipe open, side media slide in. */
export type Reveal = "rise" | "wipe" | "slide" | "fade";

/** Desktop box in design px (900 px tall screen). `h` only for media. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h?: number;
}

export type SpiceId = "cinnamon" | "starAnise" | "cardamom";

/** Round spice photos (~140 px frames): one 480 px file each. */
export const SPICE_PHOTOS: Readonly<Record<SpiceId, DishPhoto>> = {
  cinnamon: hostedPhoto("kitchen/spice-cinnamon", [480], 320),
  starAnise: hostedPhoto("kitchen/spice-star-anise", [480], 270),
  cardamom: hostedPhoto("kitchen/spice-cardamom", [480], 300),
};

export interface MediaSpec {
  type: "video" | "photo";
  /** What the frame should show (dev builds print it on the placeholder). */
  note: string;
  /** Bunny Stream GUID, once the clip exists. */
  videoId?: string;
  photo?: DishPhoto;
  /** CSS object-position for the photo, to keep the subject in frame when the crop is narrower than 3:2. */
  focus?: string;
  /** Steam ribbons drawn over the frame (the broth pot). */
  steam?: boolean;
}

interface ItemBase {
  id: string;
  d: Box;
  reveal: Reveal;
  /** Seconds, for items revealed together with a neighbour. */
  delay?: number;
  /** Stacked layout: grid columns (default 2), rows (default 1) and media aspect ratio. */
  m?: { span?: 1 | 2; rows?: 1 | 2; aspect?: string };
}

export type StageItem =
  | (ItemBase & { kind: "text" })
  | (ItemBase & {
      kind: "media";
      media: MediaSpec;
      alt?: "photoAlt";
      caption?: "photoCaption";
    })
  | (ItemBase & { kind: "caption" })
  | (ItemBase & { kind: "line" })
  /** A row of round photos; each one reveals in turn. */
  | (ItemBase & { kind: "spices"; spices: readonly SpiceId[] })
  | (ItemBase & { kind: "quote" })
  | (ItemBase & { kind: "closing" });

export interface StagePanel {
  id: StageId;
  /** Design width of the panel (px at a 900 px tall screen). */
  w: number;
  tone: PanelTone;
  /** Big chapter number: desktop position (design px). */
  numeral: { x: number; y: number };
  items: StageItem[];
}

/** Intro panel width (design px). */
export const INTRO_W = 1000;

export const STAGES: readonly StagePanel[] = [
  {
    id: "ingredients",
    w: 1300,
    tone: "cream",
    numeral: { x: 40, y: 10 },
    items: [
      {
        id: "text",
        kind: "text",
        d: { x: 90, y: 170, w: 380 },
        reveal: "rise",
      },
      {
        id: "market",
        kind: "media",
        media: {
          type: "photo",
          note: "Ảnh lớn dọc · tỏi, ớt, hành treo, rổ nguyên liệu",
          photo: shot("s1-market-9595", 2400),
        },
        d: { x: 520, y: 90, w: 480, h: 660 },
        reveal: "wipe",
        m: { aspect: "4 / 5" },
      },
      {
        id: "caption",
        kind: "caption",
        d: { x: 520, y: 770, w: 480 },
        reveal: "fade",
        delay: 0.4,
      },
      {
        id: "choosing",
        kind: "media",
        media: {
          type: "video",
          note: "Video · chợ sáng, chọn thịt bò · loop 6s",
          videoId: VIDEOS.kitchenIngredients,
          photo: shot("s1-choosing-9586"),
          focus: "65% 50%",
        },
        d: { x: 90, y: 540, w: 380, h: 250 },
        reveal: "rise",
        delay: 0.2,
        m: { span: 1, aspect: "4 / 5" },
      },
      {
        id: "noodles",
        kind: "media",
        media: {
          type: "photo",
          note: "Ảnh · thịt, xương treo trên vách tre",
          photo: shot("s1-meat-9625"),
          focus: "45% 50%",
        },
        d: { x: 1040, y: 250, w: 220, h: 300 },
        reveal: "slide",
        m: { span: 1, aspect: "4 / 5" },
      },
      {
        id: "herbs",
        kind: "media",
        media: {
          type: "photo",
          note: "Ảnh · bàn nguyên liệu: bánh phở, rau thơm, chanh, ớt",
          photo: shot("s1-spread-9615"),
          focus: "50% 65%",
        },
        d: { x: 1040, y: 580, w: 220, h: 170 },
        reveal: "slide",
        delay: 0.2,
        m: { aspect: "2 / 1" },
      },
    ],
  },
  {
    id: "broth",
    w: 1400,
    tone: "night",
    numeral: { x: 50, y: 590 },
    items: [
      {
        id: "text",
        kind: "text",
        d: { x: 80, y: 170, w: 340 },
        reveal: "rise",
      },
      {
        id: "pot",
        kind: "media",
        media: {
          type: "video",
          note: "Video dọc toàn chiều cao · nồi nước dùng sôi lăn tăn, hơi nước bốc lên · loop 12s",
          videoId: VIDEOS.kitchenBroth,
          photo: shot("s3-pot-9847"),
          focus: "62% 50%",
        },
        d: { x: 470, y: 0, w: 480, h: 900 },
        reveal: "wipe",
        m: { aspect: "2 / 3" },
      },
      {
        id: "skimming",
        kind: "media",
        media: {
          type: "photo",
          note: "Ảnh · muôi hớt bọt, cận cảnh mặt nước dùng",
          photo: shot("s3-skimming-9758"),
          focus: "40% 50%",
        },
        d: { x: 1010, y: 110, w: 330, h: 400 },
        reveal: "wipe",
        m: { span: 1, aspect: "5 / 6" },
      },
      {
        id: "line",
        kind: "line",
        d: { x: 1010, y: 535, w: 330 },
        reveal: "rise",
      },
      {
        id: "tasting",
        kind: "media",
        media: {
          type: "video",
          note: "Video · nếm nước dùng · loop 6s",
          photo: shot("s3-basket-9823"),
        },
        d: { x: 1010, y: 640, w: 330, h: 170 },
        reveal: "slide",
        m: { span: 1, aspect: "5 / 6" },
      },
    ],
  },
  {
    id: "aroma",
    w: 1300,
    tone: "teal",
    numeral: { x: 980, y: -30 },
    items: [
      {
        id: "text",
        kind: "text",
        d: { x: 750, y: 140, w: 470 },
        reveal: "rise",
      },
      {
        id: "charring",
        kind: "media",
        media: {
          type: "video",
          note: "Video lớn · hành, gừng nướng trên than hồng, cận cảnh vỏ sém vàng · loop 10s",
          videoId: VIDEOS.kitchenAroma,
          photo: shot("aroma-charring"),
          focus: "35% 50%",
        },
        d: { x: 80, y: 90, w: 600, h: 720 },
        reveal: "wipe",
        m: { aspect: "7 / 9" },
      },
      {
        id: "spices",
        kind: "spices",
        spices: ["cinnamon", "starAnise", "cardamom"],
        d: { x: 750, y: 530, w: 470 },
        reveal: "rise",
      },
    ],
  },
  {
    id: "noodles",
    w: 1200,
    tone: "sand",
    numeral: { x: 860, y: -20 },
    items: [
      {
        id: "text",
        kind: "text",
        d: { x: 80, y: 120, w: 420 },
        reveal: "rise",
      },
      {
        id: "tai-lan",
        kind: "media",
        media: {
          type: "photo",
          note: "Phở tái lăn",
          photo: dishPhotos["pho-tai-lan"],
        },
        alt: "photoAlt",
        caption: "photoCaption",
        d: { x: 80, y: 500, w: 420, h: 310 },
        reveal: "wipe",
        delay: 0.2,
        m: { aspect: "4 / 3" },
      },
      {
        id: "blanching",
        kind: "media",
        media: {
          type: "video",
          note: "Video dọc · trần bánh phở trong rổ · loop 6s",
          videoId: VIDEOS.kitchenNoodles,
          photo: shot("s4-herbs-bowl-9941"),
          focus: "40% 50%",
        },
        d: { x: 560, y: 90, w: 300, h: 520 },
        reveal: "wipe",
        m: { span: 1, rows: 2, aspect: "165 / 260" },
      },
      {
        id: "slicing",
        kind: "media",
        media: {
          type: "photo",
          note: "Ảnh · thái thịt bò mỏng",
          photo: shot("s4-slicing-9909"),
          focus: "55% 50%",
        },
        d: { x: 890, y: 220, w: 260, h: 330 },
        reveal: "slide",
        delay: 0.2,
        m: { span: 1, aspect: "165 / 124" },
      },
      {
        id: "strands",
        kind: "media",
        media: {
          type: "photo",
          note: "Ảnh ngang · cắt tấm bánh phở",
          photo: shot("s4-sheets-0702"),
          focus: "50% 45%",
        },
        d: { x: 560, y: 640, w: 590, h: 170 },
        reveal: "rise",
        delay: 0.3,
        m: { span: 1, aspect: "165 / 124" },
      },
    ],
  },
  {
    id: "serving",
    w: 1500,
    tone: "cream",
    // Fully inside the panel at rest ("05" is about 360 wide): the strip ends with this panel on screen.
    numeral: { x: 1040, y: -10 },
    items: [
      {
        id: "bowl",
        kind: "media",
        media: {
          type: "photo",
          note: "Ảnh · chan nước dùng vào bát",
          photo: shot("s5-pouring-9855"),
          focus: "55% 50%",
        },
        alt: "photoAlt",
        d: { x: 80, y: 90, w: 620, h: 720 },
        reveal: "wipe",
        m: { aspect: "4 / 5" },
      },
      {
        id: "text",
        kind: "text",
        d: { x: 780, y: 130, w: 560 },
        reveal: "rise",
      },
      {
        id: "quote",
        kind: "quote",
        d: { x: 780, y: 430, w: 600 },
        reveal: "rise",
        delay: 0.2,
      },
      {
        id: "closing",
        kind: "closing",
        d: { x: 780, y: 640, w: 600 },
        reveal: "rise",
        delay: 0.4,
      },
    ],
  },
];

/** Total strip width in design px. */
export const STRIP_W = INTRO_W + STAGES.reduce((sum, s) => sum + s.w, 0);

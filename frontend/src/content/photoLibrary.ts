import { type DishPhoto, hostedPhoto } from './hostedPhoto'

/**
 * Every photo the site shows from R2, exported from the client folder
 * docs/references/Assest/[204] PHỞ VN - Ảnh & Video Web-1/ (client picks: sheet "Ảnh chọn web", 2026-12-19) as
 * WebP at 640 / 1024 / 1600 px wide (capped at the source width; spices one 480 px file), sRGB, metadata
 * stripped, under `photos/<name>-<width>.webp` with a one-year immutable Cache-Control: give a changed photo a
 * new name rather than overwriting it. `height` is the largest file's.
 */
const p = (name: string, widths: readonly number[], height: number): DishPhoto =>
  hostedPhoto(`photos/${name}`, widths, height)

export const PHOTOS = {
  /** 5 Bước/1. Chọn nguyên liệu/DSCF0024.JPG */
  dscf0024: p('dscf0024', [640, 1024, 1600], 1066),
  /** 5 Bước/1. Chọn nguyên liệu/DSCF9586.JPG */
  dscf9586: p('dscf9586', [640, 1024, 1600], 1066),
  /** 5 Bước/1. Chọn nguyên liệu/DSCF9595.JPG */
  dscf9595: p('dscf9595', [640, 1024, 1600], 2400),
  /** 5 Bước/1. Chọn nguyên liệu/DSCF9615.JPG */
  dscf9615: p('dscf9615', [640, 1024, 1600], 1066),
  /** 5 Bước/1. Chọn nguyên liệu/DSCF9625.JPG */
  dscf9625: p('dscf9625', [640, 1024, 1600], 1066),
  /** 5 Bước/1. Chọn nguyên liệu/DSCF9926.JPG */
  dscf9926: p('dscf9926', [640, 1024, 1600], 1066),
  /** 5 Bước/1. Chọn nguyên liệu/DSCF9941.JPG */
  dscf9941: p('dscf9941', [640, 1024, 1600], 1066),
  /** 5 Bước/2. Ninh nước dùng/DSCF9823.JPG */
  dscf9823: p('dscf9823', [640, 1024, 1600], 1066),
  /** 5 Bước/2. Ninh nước dùng/DSCF9847.JPG */
  dscf9847: p('dscf9847', [640, 1024, 1600], 1066),
  /** 5 Bước/3. Đánh thức hương phở/Hoa Hồi.jpg */
  spiceStarAnise: p('spice-star-anise', [480], 270),
  /** 5 Bước/3. Đánh thức hương phở/Quế.jpg */
  spiceCinnamon: p('spice-cinnamon', [480], 320),
  /** 5 Bước/3. Đánh thức hương phở/Thảo quả.webp */
  spiceCardamom: p('spice-cardamom', [480], 300),
  /** 5 Bước/4. Bánh phở và thịt/DSCF0702.JPG */
  dscf0702: p('dscf0702', [640, 1024, 1600], 1066),
  /** 5 Bước/4. Bánh phở và thịt/DSCF9909.JPG */
  dscf9909: p('dscf9909', [640, 1024, 1600], 1066),
  /** 5 Bước/4. Bánh phở và thịt/DSCF9952.JPG */
  dscf9952: p('dscf9952', [640, 1024, 1600], 1066),
  /** 5 Bước/5. Chan nước dùng/DSCF0065.JPG */
  dscf0065: p('dscf0065', [640, 1024, 1600], 1066),
  /** 5 Bước/5. Chan nước dùng/DSCF9758.JPG */
  dscf9758: p('dscf9758', [640, 1024, 1600], 1066),
  /** 5 Bước/5. Chan nước dùng/DSCF9771.JPG */
  dscf9771: p('dscf9771', [640, 1024, 1600], 1066),
  /** 5 Bước/5. Chan nước dùng/DSCF9855.JPG */
  dscf9855: p('dscf9855', [640, 1024, 1600], 1066),
  /** 5 Bước/5. Chan nước dùng/DSCF9964.JPG */
  dscf9964: p('dscf9964', [640, 1024, 1600], 1066),
  /** Các loại phở/Phở Sài Gòn.JPG */
  phoSaiGon: p('pho-sai-gon', [640, 1024, 1600], 1066),
  /** Các loại phở/Phở bò Hà Nội.JPG */
  phoHaNoi: p('pho-ha-noi', [640, 1024, 1600], 1066),
  /** Các loại phở/Phở bò Nam Định.JPG */
  phoNamDinh: p('pho-nam-dinh', [640, 1024, 1600], 1066),
  /** Các loại phở/Phở cuốn.JPG */
  phoCuon: p('pho-cuon', [640, 1024, 1600], 1066),
  /** Các loại phở/Phở gà.JPG */
  phoGa: p('pho-ga', [640, 1024, 1600], 1066),
  /** Các loại phở/Phở tráng tay.JPG */
  phoTrangTay: p('pho-trang-tay', [640, 1024, 1600], 1066),
  /** Các loại phở/Phở tái lăn.JPG */
  phoTaiLan: p('pho-tai-lan', [640, 1024, 1600], 1066),
  /** Các loại phở/Phở xào.JPG */
  phoXao: p('pho-xao', [640, 1024, 1600], 1066),
  /** DSCF0463.JPG */
  dscf0463: p('dscf0463', [640, 1024, 1600], 1066),
  /** DSCF0536.JPG */
  dscf0536: p('dscf0536', [640, 1024, 1600], 1066),
  /** DSCF0714.JPG */
  dscf0714: p('dscf0714', [640, 1024, 1600], 1066),
  /** Phở Bò Nóng Hổi Trên Bàn Gỗ.png */
  styledBowlWoodWide: p('styled-bowl-wood-wide', [640, 1024, 1600], 761),
  /** Phở Gà.jpg */
  styledGa: p('styled-ga', [640, 1024, 1600], 1599),
  /** Phở bò Hà Nội.png */
  styledHaNoi: p('styled-ha-noi', [640, 1024, 1600], 1600),
  /** Phở bò trên bàn gỗ mộc.png */
  styledBowlTopA: p('styled-bowl-top-a', [640, 1024, 1254], 1254),
  /** Tô mì bò trên bàn gỗ mộc mạc.png */
  styledBowlTopB: p('styled-bowl-top-b', [640, 1024, 1254], 1254),
  /** Untitled Catalog4677 1.jpg */
  styledBasket: p('styled-basket', [640, 1024, 1600], 1376),
  /** phở.jpg */
  bowlDarkWide: p('bowl-dark-wide', [640, 1024, 1600], 899),
  /** frontend/src/assets/dishes (earlier export, no photo in the client folder) */
  phoChayLaiThieu: p('pho-chay-lai-thieu', [640, 800], 529),
} as const satisfies Record<string, DishPhoto>

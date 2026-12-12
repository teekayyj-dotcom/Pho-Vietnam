/** Content model, docs/architecture.md §9.2. */

export type Lang = 'en' | 'th' | 'vi'

/** Ngũ hành (five elements): Kim, Mộc, Thủy, Hỏa, Thổ. */
export type Element = 'kim' | 'moc' | 'thuy' | 'hoa' | 'tho'

/** [longitude, latitude] in degrees. */
export type LonLat = [number, number]

export type DishTag = 'bo' | 'ga' | 'vit' | 'kho' | 'cuon' | 'trang-tay' | 'chay'

export interface Asset {
  id: string
  kind: 'illustration' | 'photo' | 'video' | 'texture'
  /** Import URL once the file exists; `null` while the asset is still a placeholder. */
  src: string | null
  status: 'placeholder' | 'commissioned' | 'final'
  /** Artist or photographer, and licence. */
  credit: string
  /** Final aspect ratio (width / height), so placeholders reserve the right box. */
  aspect?: number
  /** e.g. ['bangkok'] → requires review.noReligiousRoyalSymbols (§9.4). */
  depicts?: string[]
  review?: { noSmoke: boolean; noBamboo: boolean; noReligiousRoyalSymbols?: boolean; reviewer: string }
}

/** One phở dish = one journey chapter. Display text lives in content/locales/{lng}/dishes.json under `id`. */
export interface Dish {
  /** Stable id, e.g. 'pho-nam-dinh'. Also the key in dishes.json. */
  id: string
  /** Journey order, north → south (1-based). */
  order: number
  /** Official 2025 province code = TopoJSON feature id, e.g. '37'. */
  provinceCode: string
  /** Merger context (2025 reform). The display sentence is `place` in dishes.json. */
  locality: { formerProvince?: string; formerDistrict?: string; note?: string }
  /** Pin position, steam-trail waypoint and transit distance. Approximate, not survey data. */
  anchor: LonLat
  /** Accent colour and motif. */
  element: Element
  /** Only Phở Hà Nội and Phở Nam Định (architecture §9.3). */
  heritage?: 'national-ich'
  tags: DishTag[]
  assets: Asset[]
}

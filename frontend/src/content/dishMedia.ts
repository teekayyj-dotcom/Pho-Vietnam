import type { DishId } from './dishes'
import { type DishPhoto } from './dishPhotos'

/**
 * Extra media for the dish page, laid out between the paragraphs of the story (pages/DishPage.tsx). Every dish
 * gets the same rhythm of slots; a slot without a file shows a "coming soon" frame, so the layout can be reviewed
 * before the shoot. To fill a slot, add the file here per dish: photos as `DishPhoto` (see dishPhotos.ts), videos
 * as Bunny Stream ids (see videos.ts).
 */
export type DishMediaSlot =
  | { kind: 'image'; photo?: DishPhoto; alt?: string }
  | { kind: 'video'; videoId?: string }

export interface DishMedia {
  /** Beside the first paragraph (portrait). */
  aside: DishMediaSlot
  /** Full width, between the first and second paragraph. */
  wide: DishMediaSlot
  /** Beside the second paragraph (portrait). */
  aside2: DishMediaSlot
  /** A pair, before the last paragraph. */
  pair: [DishMediaSlot, DishMediaSlot]
}

const EMPTY: DishMedia = {
  aside: { kind: 'image' },
  wide: { kind: 'video' },
  aside2: { kind: 'image' },
  pair: [{ kind: 'image' }, { kind: 'image' }],
}

/** Per-dish files. Empty for now: the client's photo and video shoot is pending. */
const MEDIA: Partial<Record<DishId, Partial<DishMedia>>> = {}

export function getDishMedia(id: DishId): DishMedia {
  return { ...EMPTY, ...MEDIA[id] }
}

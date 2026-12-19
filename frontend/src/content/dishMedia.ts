import type { DishId } from './dishes'
import type { DishPhoto } from './hostedPhoto'
import { PHOTOS } from './photoLibrary'

/**
 * Extra media for the dish page, laid out between the paragraphs of the story (pages/DishPage.tsx). Every dish
 * gets the same rhythm of slots; a slot without a file shows a "coming soon" frame, so the layout can be reviewed
 * before the shoot. To fill a slot, add the file here per dish: photos as `DishPhoto` (see dishPhotos.ts), videos
 * as Bunny Stream ids (see videos.ts). A video slot with a `photo` shows the photo until its clip exists.
 *
 * Photos: the client folder docs/references/Assest/[204] PHỞ VN - Ảnh & Video Web-1/ (see photoLibrary.ts).
 * `alt: ''` marks a scene that is not the dish itself (kitchen, market, ingredients): decorative next to the
 * story; without `alt` the frame takes the dish's own photo alt.
 */
interface SlotPhoto {
  photo?: DishPhoto
  alt?: string
  /** CSS object-position, to keep the subject in frame when the slot crops the photo. */
  focus?: string
  /** Cut-out on a transparent background: show it whole on the frame's colour instead of cropping. */
  contain?: boolean
}

export type DishMediaSlot = ({ kind: 'image' } & SlotPhoto) | ({ kind: 'video'; videoId?: string } & SlotPhoto)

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

const P = PHOTOS

/** A scene that is not the dish itself (empty alt, see above). */
const scene = (photo: DishPhoto, focus?: string): SlotPhoto => ({
  photo,
  alt: '',
  focus,
})

/*
 * Picked from the client folder for each page (sheet "Ảnh chọn web" notes no dish-page photos): the dish's own
 * styled shots where the folder has them, then the kitchen and market scenes closest to the story. All decorative
 * next to the text (`scene`): the dish's own photo, with its alt, is the page's lead.
 */
const MEDIA: Partial<Record<DishId, Partial<DishMedia>>> = {
  'pho-trang-kim': {
    aside: { kind: 'image', ...scene(P.dscf9595) },
    wide: { kind: 'video', ...scene(P.dscf9615) },
    aside2: { kind: 'image', ...scene(P.dscf0702, '45% 50%') },
    pair: [
      { kind: 'image', ...scene(P.dscf0463) },
      { kind: 'image', ...scene(P.dscf9926) },
    ],
  },
  'pho-ha-noi': {
    aside: { kind: 'image', ...scene(P.styledHaNoi) },
    wide: { kind: 'video', ...scene(P.styledBowlWoodWide) },
    aside2: { kind: 'image', ...scene(P.dscf9771, '55% 50%') },
    pair: [
      { kind: 'image', ...scene(P.dscf9586, '60% 50%') },
      { kind: 'image', ...scene(P.styledBasket) },
    ],
  },
  'pho-ga': {
    aside: { kind: 'image', ...scene(P.styledGa) },
    wide: { kind: 'video', ...scene(P.dscf0024) },
    aside2: { kind: 'image', ...scene(P.dscf0065, '55% 50%') },
    pair: [
      { kind: 'image', ...scene(P.dscf9758) },
      { kind: 'image', ...scene(P.dscf9941) },
    ],
  },
  'pho-tai-lan': {
    aside: { kind: 'image', ...scene(P.styledBowlTopA) },
    wide: { kind: 'video', ...scene(P.dscf9964) },
    aside2: { kind: 'image', ...scene(P.dscf9909, '50% 50%') },
    pair: [
      { kind: 'image', ...scene(P.dscf9952) },
      { kind: 'image', ...scene(P.dscf9625) },
    ],
  },
  'pho-xao': {
    aside: { kind: 'image', ...scene(P.dscf0536, '50% 50%') },
    wide: { kind: 'video', ...scene(P.dscf9615) },
    aside2: { kind: 'image', ...scene(P.dscf9926, '60% 50%') },
    pair: [
      { kind: 'image', ...scene(P.dscf9909) },
      { kind: 'image', ...scene(P.dscf9941) },
    ],
  },
  'pho-cuon-truc-bach': {
    aside: { kind: 'image', ...scene(P.phoCuon, '50% 50%') },
    wide: { kind: 'video', ...scene(P.dscf0702) },
    aside2: { kind: 'image', ...scene(P.dscf9926, '60% 50%') },
    pair: [
      { kind: 'image', ...scene(P.dscf9909) },
      { kind: 'image', ...scene(P.dscf9586) },
    ],
  },
  'pho-nam-dinh': {
    aside: { kind: 'image', ...scene(P.dscf9855, '55% 50%') },
    wide: { kind: 'video', ...scene(P.bowlDarkWide) },
    aside2: { kind: 'image', ...scene(P.dscf9823, '45% 50%') },
    pair: [
      { kind: 'image', ...scene(P.styledBowlTopB) },
      { kind: 'image', ...scene(P.dscf9952) },
    ],
  },
  'pho-chay-lai-thieu': {
    aside: { kind: 'image', ...scene(P.dscf0702, '45% 50%') },
    wide: { kind: 'video', ...scene(P.dscf9615) },
    aside2: { kind: 'image', ...scene(P.dscf9926, '60% 50%') },
    pair: [
      { kind: 'image', ...scene(P.dscf9941) },
      { kind: 'image', ...scene(P.spiceCardamom) },
    ],
  },
  'pho-sai-gon': {
    aside: { kind: 'image', ...scene(P.dscf0065, '55% 50%') },
    wide: { kind: 'video', ...scene(P.dscf9847) },
    aside2: { kind: 'image', ...scene(P.dscf9941, '50% 50%') },
    pair: [
      { kind: 'image', ...scene(P.dscf9823) },
      { kind: 'image', ...scene(P.dscf9964) },
    ],
  },
}

export function getDishMedia(id: DishId): DishMedia {
  return { ...EMPTY, ...MEDIA[id] }
}

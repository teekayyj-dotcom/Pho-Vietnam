import type { DishId } from './dishes'
import { type DishPhoto, hostedPhoto } from './dishPhotos'

/**
 * Extra media for the dish page, laid out between the paragraphs of the story (pages/DishPage.tsx). Every dish
 * gets the same rhythm of slots; a slot without a file shows a "coming soon" frame, so the layout can be reviewed
 * before the shoot. To fill a slot, add the file here per dish: photos as `DishPhoto` (see dishPhotos.ts), videos
 * as Bunny Stream ids (see videos.ts). A video slot with a `photo` shows the photo until its clip exists.
 *
 * Photos: the client folder docs/references/Assest/Phở/[204] PHỞ VN - Ảnh & Video Web/, exported to R2 as
 * `dish-media/<name>` (or reused from `kitchen/<name>`, the five-steps shoot). `alt: ''` marks a scene that is not
 * the dish itself (kitchen, market, ingredients): decorative next to the story; without `alt` the frame takes the
 * dish's own photo alt.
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

/** Exports at 640 / 1024 / 1600 px wide, capped at the source width (then the last width is the source's). */
const W3 = [640, 1024, 1600]
const P = {
  // dish-media/
  trangTayChef: hostedPhoto('dish-media/trang-tay-chef', [640, 1024, 1366], 911),
  trangTayStreet: hostedPhoto('dish-media/trang-tay-street', [640, 1024, 1280], 960),
  trangTaySheet: hostedPhoto('dish-media/trang-tay-sheet', W3, 1067),
  chickenPlate: hostedPhoto('dish-media/chicken-plate', W3, 1067),
  sheetsDrying: hostedPhoto('dish-media/sheets-drying', [640, 1024, 1280], 960),
  taiBowlPortrait: hostedPhoto('dish-media/tai-bowl-portrait', W3, 2133),
  pouringBroth: hostedPhoto('dish-media/pouring-broth', W3, 1067),
  haNoiBowl: hostedPhoto('dish-media/ha-noi-bowl', W3, 1600),
  tetBasket: hostedPhoto('dish-media/tet-basket', W3, 1376),
  gaBowl: hostedPhoto('dish-media/ga-bowl', W3, 1600),
  bowlInHands: hostedPhoto('dish-media/bowl-in-hands', W3, 1067),
  taiBowlTray: hostedPhoto('dish-media/tai-bowl-tray', [640, 1024, 1254], 1254),
  pouringBrothWide: hostedPhoto('dish-media/pouring-broth-wide', W3, 616),
  ladle: hostedPhoto('dish-media/ladle', W3, 1067),
  tableSpread: hostedPhoto('dish-media/table-spread', W3, 1067),
  xaoPlate: hostedPhoto('dish-media/xao-plate', [640, 1024, 1366], 911),
  tableSpread2: hostedPhoto('dish-media/table-spread-2', W3, 1067),
  cuonSetPortrait: hostedPhoto('dish-media/cuon-set-portrait', W3, 2083),
  cuonSet: hostedPhoto('dish-media/cuon-set', W3, 1163),
  cuonPlate: hostedPhoto('dish-media/cuon-plate', W3, 1517),
  tableHanging: hostedPhoto('dish-media/table-hanging', [640, 1024, 1366], 911),
  bowlPeanuts: hostedPhoto('dish-media/bowl-peanuts', [640, 1024, 1254], 1254),
  bowlSteamWide: hostedPhoto('dish-media/bowl-steam-wide', W3, 761),
  bowlRedCloth: hostedPhoto('dish-media/bowl-red-cloth', W3, 1602),
  namDinhBowl: hostedPhoto('dish-media/nam-dinh-bowl', W3, 1383),
  pourLadle: hostedPhoto('dish-media/pour-ladle', W3, 1067),
  saiGonChef: hostedPhoto('dish-media/sai-gon-chef', W3, 1067),
  brothPourStreet: hostedPhoto('dish-media/broth-pour-street', W3, 900),
  meatballBowl: hostedPhoto('dish-media/meatball-bowl', W3, 1067),
  // kitchen/ (the five-steps shoot, also used by the kitchen section)
  hangingMeat: hostedPhoto('kitchen/ingredients-market', W3, 1067),
  noodlesByHand: hostedPhoto('kitchen/ingredients-choosing', W3, 1067),
  noodlesSpread: hostedPhoto('kitchen/ingredients-noodles', W3, 1067),
  herbs: hostedPhoto('kitchen/ingredients-herbs', W3, 1067),
  aromatics: hostedPhoto('kitchen/aroma-charring', W3, 1067),
  brothPot: hostedPhoto('kitchen/broth-pot', W3, 1067),
  skimming: hostedPhoto('kitchen/broth-skimming', W3, 1067),
  blanching: hostedPhoto('kitchen/noodles-blanching', W3, 1067),
  slicing: hostedPhoto('kitchen/noodles-slicing', W3, 1067),
  beefIntoBowl: hostedPhoto('kitchen/noodles-strands', W3, 1067),
}

/** A scene that is not the dish itself (empty alt, see above). */
const scene = (photo: DishPhoto, focus?: string): SlotPhoto => ({
  photo,
  alt: '',
  focus,
})

const MEDIA: Partial<Record<DishId, Partial<DishMedia>>> = {
  'pho-trang-kim': {
    aside: { kind: 'image', ...scene(P.trangTayChef, '45% 50%') },
    wide: { kind: 'video', ...scene(P.trangTayStreet) },
    aside2: { kind: 'image', ...scene(P.trangTaySheet, '40% 50%') },
    pair: [
      { kind: 'image', ...scene(P.chickenPlate) },
      { kind: 'image', ...scene(P.sheetsDrying) },
    ],
  },
  'pho-ha-noi': {
    aside: { kind: 'image', photo: P.taiBowlPortrait },
    wide: { kind: 'video', ...scene(P.pouringBroth) },
    aside2: { kind: 'image', photo: P.haNoiBowl },
    pair: [
      { kind: 'image', ...scene(P.hangingMeat, '68% 50%') },
      { kind: 'image', ...scene(P.tetBasket) },
    ],
  },
  'pho-ga': {
    aside: { kind: 'image', photo: P.gaBowl },
    wide: { kind: 'video', ...scene(P.bowlInHands) },
    aside2: { kind: 'image', ...scene(P.slicing, '55% 50%') },
    pair: [
      { kind: 'image', ...scene(P.skimming) },
      { kind: 'image', ...scene(P.blanching) },
    ],
  },
  'pho-tai-lan': {
    aside: { kind: 'image', photo: P.taiBowlTray },
    wide: { kind: 'video', ...scene(P.pouringBrothWide) },
    aside2: { kind: 'image', ...scene(P.beefIntoBowl, '50% 50%') },
    pair: [
      { kind: 'image', ...scene(P.ladle) },
      { kind: 'image', ...scene(P.tableSpread) },
    ],
  },
  'pho-xao': {
    aside: { kind: 'image', photo: P.xaoPlate, contain: true },
    wide: { kind: 'video', ...scene(P.tableSpread2) },
    aside2: { kind: 'image', ...scene(P.noodlesByHand, '40% 50%') },
    pair: [
      { kind: 'image', ...scene(P.herbs) },
      { kind: 'image', ...scene(P.aromatics) },
    ],
  },
  'pho-cuon-truc-bach': {
    aside: { kind: 'image', photo: P.cuonSetPortrait },
    wide: { kind: 'video', photo: P.cuonSet },
    aside2: { kind: 'image', photo: P.cuonPlate, contain: true },
    pair: [
      { kind: 'image', ...scene(P.tableHanging) },
      { kind: 'image', ...scene(P.noodlesSpread) },
    ],
  },
  'pho-nam-dinh': {
    aside: { kind: 'image', ...scene(P.bowlPeanuts) },
    wide: { kind: 'video', ...scene(P.bowlSteamWide) },
    aside2: { kind: 'image', ...scene(P.bowlRedCloth) },
    pair: [
      { kind: 'image', photo: P.namDinhBowl, contain: true },
      { kind: 'image', ...scene(P.pourLadle) },
    ],
  },
  'pho-chay-lai-thieu': {
    aside: { kind: 'image', ...scene(P.sheetsDrying, '60% 50%') },
    wide: { kind: 'video', ...scene(P.noodlesSpread) },
    aside2: { kind: 'image', ...scene(P.noodlesByHand, '40% 50%') },
    pair: [
      { kind: 'image', ...scene(P.herbs) },
      { kind: 'image', ...scene(P.tableHanging) },
    ],
  },
  'pho-sai-gon': {
    aside: { kind: 'image', photo: P.saiGonChef, focus: '45% 50%' },
    wide: { kind: 'video', ...scene(P.brothPourStreet) },
    aside2: { kind: 'image', ...scene(P.meatballBowl, '50% 50%') },
    pair: [
      { kind: 'image', ...scene(P.brothPot) },
      { kind: 'image', ...scene(P.pourLadle) },
    ],
  },
}

export function getDishMedia(id: DishId): DishMedia {
  return { ...EMPTY, ...MEDIA[id] }
}

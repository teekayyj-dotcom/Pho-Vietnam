import type { DishId } from './dishes'
import type { DishPhoto } from './hostedPhoto'
import { PHOTOS } from './photoLibrary'

export { type DishPhoto, hostedPhoto } from './hostedPhoto'

/*
 * The dish photos (map panel, dish page, journey chapters): the client's picks, sheet "Ảnh chọn web" (2026-12-19).
 * Phở cuốn is the noted DSCF0714; the other noted DSCF numbers are not in the folder, whose "Các loại phở" set
 * (one retouched photo per dish) stands in for them, and for Phở bò Hà Nội, which has no note. Phở chay Lái Thiêu
 * has no photo in the folder: its earlier export stays. Files: see photoLibrary.ts.
 * Every dish has a photo; a dish without one would be `undefined` and get the panel's placeholder card.
 */
export const dishPhotos: Readonly<Record<DishId, DishPhoto | undefined>> = {
  'pho-trang-kim': PHOTOS.phoTrangTay,
  'pho-ha-noi': PHOTOS.phoHaNoi,
  'pho-ga': PHOTOS.phoGa,
  'pho-tai-lan': PHOTOS.phoTaiLan,
  'pho-xao': PHOTOS.phoXao,
  'pho-cuon-truc-bach': PHOTOS.dscf0714,
  'pho-nam-dinh': PHOTOS.phoNamDinh,
  'pho-chay-lai-thieu': PHOTOS.phoChayLaiThieu,
  'pho-sai-gon': PHOTOS.phoSaiGon,
}

export function getDishPhoto(id: string): DishPhoto | undefined {
  return (dishPhotos as Record<string, DishPhoto | undefined>)[id]
}

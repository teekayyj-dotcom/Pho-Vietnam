import type { DishId } from './dishes'

/*
 * Dish photos for the journey chapters (docs/content-flow.md §2b). Sources stay in docs/source/Pho_img/;
 * these are WebP exports at 640 / 1024 / 1600 px wide (capped at the source width), metadata stripped.
 * Static imports resolve to hashed URLs (each file is far above Vite's inline limit), so nothing is
 * inlined into JS and a file is only fetched when an <img> renders it.
 * Every dish has a photo; a dish without one would be `undefined` and get the panel's placeholder card.
 */
import chay640 from '@/assets/dishes/pho-chay-lai-thieu-640.webp'
import chay800 from '@/assets/dishes/pho-chay-lai-thieu-800.webp'
import cuon640 from '@/assets/dishes/pho-cuon-truc-bach-640.webp'
import cuon1024 from '@/assets/dishes/pho-cuon-truc-bach-1024.webp'
import cuon1600 from '@/assets/dishes/pho-cuon-truc-bach-1600.webp'
import ga640 from '@/assets/dishes/pho-ga-640.webp'
import ga1024 from '@/assets/dishes/pho-ga-1024.webp'
import ga1600 from '@/assets/dishes/pho-ga-1600.webp'
import haNoi640 from '@/assets/dishes/pho-ha-noi-640.webp'
import haNoi1024 from '@/assets/dishes/pho-ha-noi-1024.webp'
import haNoi1600 from '@/assets/dishes/pho-ha-noi-1600.webp'
import namDinh640 from '@/assets/dishes/pho-nam-dinh-640.webp'
import namDinh1024 from '@/assets/dishes/pho-nam-dinh-1024.webp'
import namDinh1600 from '@/assets/dishes/pho-nam-dinh-1600.webp'
import taiLan640 from '@/assets/dishes/pho-tai-lan-640.webp'
import taiLan1024 from '@/assets/dishes/pho-tai-lan-1024.webp'
import taiLan1600 from '@/assets/dishes/pho-tai-lan-1600.webp'
import saiGon640 from '@/assets/dishes/pho-sai-gon-640.webp'
import saiGon1024 from '@/assets/dishes/pho-sai-gon-1024.webp'
import saiGon1600 from '@/assets/dishes/pho-sai-gon-1600.webp'
import xao640 from '@/assets/dishes/pho-xao-640.webp'
import xao1024 from '@/assets/dishes/pho-xao-1024.webp'
import xao1600 from '@/assets/dishes/pho-xao-1600.webp'
import trangKim640 from '@/assets/dishes/pho-trang-kim-640.webp'
import trangKim1024 from '@/assets/dishes/pho-trang-kim-1024.webp'
import trangKim1600 from '@/assets/dishes/pho-trang-kim-1600.webp'

export interface DishPhoto {
  /** Default candidate (the 1024 file, or the largest one when the source is smaller). */
  src: string
  /** `url 640w, url 1024w, …` for `<img srcSet>`; pair it with a `sizes` attribute. */
  srcSet: string
  /** Intrinsic size of the largest file, for `width`/`height` (aspect ratio, no layout shift). */
  width: number
  height: number
}

function photo(files: [url: string, width: number][], height: number, src = files[1]?.[0] ?? files[0][0]): DishPhoto {
  const width = files[files.length - 1][1]
  return { src, srcSet: files.map(([url, w]) => `${url} ${w}w`).join(', '), width, height }
}

export const dishPhotos: Readonly<Record<DishId, DishPhoto | undefined>> = {
  'pho-trang-kim': photo([[trangKim640, 640], [trangKim1024, 1024], [trangKim1600, 1600]], 1066),
  'pho-ha-noi': photo([[haNoi640, 640], [haNoi1024, 1024], [haNoi1600, 1600]], 1059),
  'pho-ga': photo([[ga640, 640], [ga1024, 1024], [ga1600, 1600]], 1061),
  'pho-tai-lan': photo([[taiLan640, 640], [taiLan1024, 1024], [taiLan1600, 1600]], 1053),
  'pho-xao': photo([[xao640, 640], [xao1024, 1024], [xao1600, 1600]], 1061),
  'pho-cuon-truc-bach': photo([[cuon640, 640], [cuon1024, 1024], [cuon1600, 1600]], 1070),
  'pho-nam-dinh': photo([[namDinh640, 640], [namDinh1024, 1024], [namDinh1600, 1600]], 1062),
  // Source is 800 px wide: never upscaled.
  'pho-chay-lai-thieu': photo([[chay640, 640], [chay800, 800]], 529),
  'pho-sai-gon': photo([[saiGon640, 640], [saiGon1024, 1024], [saiGon1600, 1600]], 1062),
}

export function getDishPhoto(id: string): DishPhoto | undefined {
  return (dishPhotos as Record<string, DishPhoto | undefined>)[id]
}

import type { Dish, Element } from './types'

/**
 * The 9 dishes in journey order, north → south (docs/architecture.md §9.1).
 * Province codes follow the post-1 July 2025 34-unit scheme and join the TopoJSON feature ids.
 * Anchors are approximate locality coordinates for the map pin and the steam trail only.
 * Hà Nội (01) hosts five dishes and TP. Hồ Chí Minh (79) two. Inside the Hà Nội cluster the anchors are
 * symbolic, spread about 0.07° around the old quarter so the five pins stay readable at the cluster zoom.
 * Cao Bằng and Pleiku were dropped on 2026-12-12 (client list); tái lăn and phở xào were added.
 */
export const dishes: readonly Dish[] = [
  {
    id: 'pho-trang-kim',
    order: 1,
    provinceCode: '08',
    locality: {
      formerProvince: 'Hà Giang',
      formerDistrict: 'Quản Bạ',
      note: 'Tráng Kìm. Post-2025 commune name still to verify (district level abolished).',
    },
    anchor: [105.0, 23.06],
    element: 'tho',
    tags: ['ga', 'trang-tay'],
    assets: [],
  },
  {
    id: 'pho-ha-noi',
    order: 2,
    provinceCode: '01',
    locality: {},
    anchor: [105.852, 21.028],
    element: 'kim',
    heritage: 'national-ich',
    tags: ['bo'],
    assets: [],
  },
  {
    id: 'pho-ga',
    order: 3,
    provinceCode: '01',
    locality: {},
    anchor: [105.78, 21.0],
    element: 'thuy',
    tags: ['ga'],
    assets: [],
  },
  {
    id: 'pho-tai-lan',
    order: 4,
    provinceCode: '01',
    locality: {},
    anchor: [105.875, 20.965],
    element: 'hoa',
    tags: ['bo', 'xao'],
    assets: [],
  },
  {
    id: 'pho-xao',
    order: 5,
    provinceCode: '01',
    locality: {},
    anchor: [105.93, 21.04],
    element: 'hoa',
    tags: ['bo', 'xao'],
    assets: [],
  },
  {
    id: 'pho-cuon-truc-bach',
    order: 6,
    provinceCode: '01',
    locality: { note: 'Ngũ Xã, Trúc Bạch area. Ward names changed in the 2025 reform: verify the current ward.' },
    anchor: [105.835, 21.095],
    element: 'moc',
    tags: ['bo', 'cuon'],
    assets: [],
  },
  {
    id: 'pho-nam-dinh',
    order: 7,
    provinceCode: '37',
    locality: { formerProvince: 'Nam Định' },
    anchor: [106.17, 20.42],
    element: 'tho',
    heritage: 'national-ich',
    tags: ['bo'],
    assets: [],
  },
  {
    id: 'pho-chay-lai-thieu',
    order: 8,
    provinceCode: '79',
    locality: {
      formerProvince: 'Bình Dương',
      formerDistrict: 'Thuận An',
      note: 'Phường Lái Thiêu (Resolution 1685/NQ-UBTVQH15).',
    },
    anchor: [106.7, 10.91],
    element: 'moc',
    tags: ['chay'],
    assets: [],
  },
  {
    id: 'pho-sai-gon',
    order: 9,
    provinceCode: '79',
    locality: {},
    anchor: [106.7, 10.78],
    element: 'moc',
    tags: ['bo'],
    assets: [],
  },
]

export type DishId =
  | 'pho-trang-kim'
  | 'pho-ha-noi'
  | 'pho-ga'
  | 'pho-tai-lan'
  | 'pho-xao'
  | 'pho-cuon-truc-bach'
  | 'pho-nam-dinh'
  | 'pho-chay-lai-thieu'
  | 'pho-sai-gon'

export function getDish(id: string): Dish | undefined {
  return dishes.find((d) => d.id === id)
}

/** Dishes grouped by province code, each group in journey order (tooltips, the explore panel). */
export const dishesByProvince: ReadonlyMap<string, readonly Dish[]> = dishes.reduce((m, d) => {
  m.set(d.provinceCode, [...(m.get(d.provinceCode) ?? []), d])
  return m
}, new Map<string, Dish[]>())

/** Province codes that host at least one dish, in journey order. */
export const DISH_PROVINCE_CODES: readonly string[] = [...dishesByProvince.keys()]

/** Display number in journey order: "01" … "09". */
export function dishNumber(dish: Dish): string {
  return String(dish.order).padStart(2, '0')
}

const EARTH_RADIUS_KM = 6371
const rad = (deg: number) => (deg * Math.PI) / 180

/**
 * Great-circle distance between two dishes' anchors, rounded to km. Same maths as d3.geoDistance,
 * kept dependency-free so d3-geo stays in the lazy map chunk. Never typed by hand.
 */
export function distanceKm(a: Dish, b: Dish): number {
  const [lon1, lat1] = a.anchor.map(rad)
  const [lon2, lat2] = b.anchor.map(rad)
  const h = Math.sin((lat2 - lat1) / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2
  return Math.round(2 * Math.asin(Math.min(1, Math.sqrt(h))) * EARTH_RADIUS_KM)
}

/** Ngũ hành accent per element, as an identity colour token (use as `var(--color-<token>)`). */
export const ELEMENT_TOKEN: Record<Element, string> = {
  kim: 'ink-soft',
  moc: 'teal',
  thuy: 'teal-night',
  hoa: 'plum',
  tho: 'gold-deep',
}

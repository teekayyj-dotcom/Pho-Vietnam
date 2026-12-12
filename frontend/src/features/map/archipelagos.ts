/**
 * Vietnam's offshore archipelagos: ALWAYS drawn and labelled as Vietnamese territory (architecture §6.1).
 * Quần đảo Hoàng Sa is part of TP. Đà Nẵng (48); Quần đảo Trường Sa is part of tỉnh Khánh Hòa (56).
 * Geometry: src/assets/geo/archipelagos.topo.json. Labels: `map:archipelagos.<id>.*`.
 * No d3 here, so this module is safe to import from the main bundle.
 */
export type ArchipelagoId = 'hoang-sa' | 'truong-sa'
export type ArchipelagoParent = '48' | '56'

export const ARCHIPELAGO_IDS: readonly ArchipelagoId[] = ['hoang-sa', 'truong-sa']

export const ARCHIPELAGO_PARENT: Readonly<Record<ArchipelagoId, ArchipelagoParent>> = {
  'hoang-sa': '48',
  'truong-sa': '56',
}

/** The archipelago that belongs to a province code, if any. */
export function archipelagoOf(code: string): ArchipelagoId | undefined {
  return ARCHIPELAGO_IDS.find((id) => ARCHIPELAGO_PARENT[id] === code)
}

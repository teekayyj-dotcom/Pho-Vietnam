import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { dishesByProvince } from '@/content'
import { stripLangTags } from '@/lib/text'

import { type ArchipelagoId, archipelagoOf } from './archipelagos'

export interface ArchipelagoText {
  name: string
  parent: string
  a11y: string
  /** Portrait inset label, three short lines. */
  inset: [string, string, string]
}

/** Localized map labels: province names (`map:provinces.<code>`), dish names, archipelago labels. */
export function useMapText() {
  const { t } = useTranslation(['map', 'dishes'])

  return useMemo(() => {
    const provinceName = (code: string) => t(`map:provinces.${code}` as 'map:provinces.01')
    const dishNames = (code: string) =>
      (dishesByProvince.get(code) ?? []).map((d) => t(`dishes:${d.id}.name` as 'dishes:pho-ha-noi.name'))
    const archipelago = (id: ArchipelagoId): ArchipelagoText => ({
      name: t(`map:archipelagos.${id}.name`),
      parent: t(`map:archipelagos.${id}.parent`),
      a11y: t(`map:archipelagos.${id}.a11y`),
      inset: [
        t(`map:archipelagos.${id}.inset.line1`),
        t(`map:archipelagos.${id}.inset.line2`),
        t(`map:archipelagos.${id}.inset.line3`),
      ],
    })
    /** Accessible name: "Đà Nẵng, including the Hoàng Sa Archipelago: <dishes>". */
    const provinceLabel = (code: string) => {
      let name = provinceName(code)
      const arch = archipelagoOf(code)
      if (arch) name = t('map:provinceIncludes', { name, archipelago: archipelago(arch).name })
      const dishes = dishNames(code)
      const label = dishes.length ? t('map:provinceWithDishes', { name, dishes: dishes.join(', ') }) : name
      return stripLangTags(label)
    }
    return { t, provinceName, dishNames, archipelago, provinceLabel }
  }, [t])
}

export type MapText = ReturnType<typeof useMapText>

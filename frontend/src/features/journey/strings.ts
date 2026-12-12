import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

/** Journey UI strings (`map:journey.*` in content/locales/{en,th,vi}/map.json). */
type Key = 'intro' | 'skip' | 'exploreLead'

export function useJourneyStrings() {
  const { t } = useTranslation('map')
  return useMemo(() => (key: Key) => t(`journey.${key}`), [t])
}

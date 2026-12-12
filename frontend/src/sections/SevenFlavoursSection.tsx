import { useTranslation } from 'react-i18next'

import { PlaceholderSection } from './PlaceholderSection'

/** PLACEHOLDER: the seven flavours, pinned statement on the teal stage (content-flow §8). */
export function SevenFlavoursSection() {
  const { t } = useTranslation()
  return <PlaceholderSection id="seven-flavours" title={t('sections.sevenFlavours')} look="stage" />
}

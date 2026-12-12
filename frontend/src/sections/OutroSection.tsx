import { useTranslation } from 'react-i18next'

import { PlaceholderSection } from './PlaceholderSection'

/** PLACEHOLDER: heritage note, thanks, the book closes, sources (content-flow §11). */
export function OutroSection() {
  const { t } = useTranslation()
  return <PlaceholderSection id="outro" title={t('sections.outro')} look="cream" />
}

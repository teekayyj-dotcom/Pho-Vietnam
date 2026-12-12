import { useTranslation } from 'react-i18next'

import { PlaceholderSection } from './PlaceholderSection'

/** PLACEHOLDER: the Bangkok event, on the sand backdrop gradient (content-flow §10). */
export function BangkokSection() {
  const { t } = useTranslation()
  return <PlaceholderSection id="bangkok" title={t('sections.bangkok')} look="sand" />
}

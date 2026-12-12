import { useTranslation } from 'react-i18next'

import { PlaceholderSection } from './PlaceholderSection'

/** PLACEHOLDER: Chef Quân and the 5-finger method, teal stage (content-flow §6). */
export function ChefSection() {
  const { t } = useTranslation()
  return <PlaceholderSection id="chef" title={t('sections.chef')} look="stage" />
}

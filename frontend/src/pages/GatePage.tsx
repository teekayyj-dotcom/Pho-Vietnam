import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'

import { LanguageGate } from '@/features/language-gate'
import { getSessionLanguage } from '@/i18n'

/**
 * `/` (architecture §4.1, §5.1): a language chosen before (localStorage, or this session when storage
 * is unavailable) redirects straight to `/<lang>`; otherwise the first-visit language gate.
 */
export function GatePage() {
  const navigate = useNavigate()
  // Read once: after a choice in the gate we navigate ourselves (with the exit fade), not via this redirect.
  const [stored] = useState(getSessionLanguage)
  if (stored) return <Navigate to={`/${stored}`} replace />
  return <LanguageGate onChosen={(lng) => navigate(`/${lng}`, { replace: true })} />
}

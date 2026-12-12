import { Component, type ErrorInfo, lazy, type ReactNode, Suspense } from 'react'
import { useTranslation } from 'react-i18next'

import type { VietnamMapProps } from './types'

const VietnamMapImpl = lazy(() => import('./VietnamMapImpl'))

function MapFallback({ kind }: { kind: 'loading' | 'error' }) {
  const { t } = useTranslation('map')
  return (
    <div
      className="flex size-full items-center justify-center text-sm text-ink-soft"
      role={kind === 'error' ? 'alert' : 'status'}
    >
      {kind === 'error' ? t('error') : t('loading')}
    </div>
  )
}

class MapErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('VietnamMap failed', error, info.componentStack)
  }
  render() {
    return this.state.failed ? <MapFallback kind="error" /> : this.props.children
  }
}

/**
 * Map of Vietnam: 34 provinces, Hoàng Sa and Trường Sa always drawn and labelled.
 * The heavy module (d3-geo, topojson-client, TopoJSON fetch) is lazy-loaded; the component fills its parent.
 */
export function VietnamMap(props: VietnamMapProps) {
  return (
    <MapErrorBoundary>
      <Suspense fallback={<MapFallback kind="loading" />}>
        <VietnamMapImpl {...props} />
      </Suspense>
    </MapErrorBoundary>
  )
}

import { CountryOverviewMap } from '@/features/map'
import { useAppReady } from '@/lib/appReady'

/**
 * The "printed map" on the book's map page (BookSection `mapSlot`): the static whole-country overview,
 * dish provinces washed, both archipelagos shown. Filled into the page's map panel. Mounted once the
 * loading screen has gone, so the lazy map chunk and the TopoJSON never compete with the loader;
 * the live map in JourneySection reuses both.
 */
export function BookMapPreview() {
  const ready = useAppReady()
  return ready ? <CountryOverviewMap className="absolute inset-0 aspect-auto h-full max-h-none" /> : null
}

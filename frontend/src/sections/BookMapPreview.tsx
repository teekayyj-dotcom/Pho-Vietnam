import { CountryOverviewMap } from '@/features/map'
import { useAppReady } from '@/lib/appReady'

/**
 * The "printed map" on the book's map page (BookSection `mapSlot`): the static whole-country overview,
 * dish provinces washed, both archipelagos shown (portrait: in framed insets), centred in the page's map
 * panel by `.pho-print-map` (book.css), which BookSection sizes. At the end of the book it lands exactly on
 * JourneySection's live map (BookSection measures both) and the two crossfade in place.
 * Mounted once the loading screen has gone, so the lazy map chunk and the TopoJSON never compete with the
 * loader; the live map in JourneySection reuses both.
 */
export function BookMapPreview() {
  const ready = useAppReady()
  return ready ? (
    <div className="pho-print-map" data-book-print-map="">
      <CountryOverviewMap className="absolute inset-0 aspect-auto h-full max-h-none" />
    </div>
  ) : null
}

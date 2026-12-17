import { useCallback } from "react";
import { useTranslation } from "react-i18next";

import type { TerrainStop } from "../contract";

/**
 * A stop's display name in the page language. Place names (Hà Nội, Nam Định, Sài Gòn) stay Vietnamese; a stop
 * with a descriptive name (Vùng núi phía Bắc) is translated under `terrain.stops.<id>`. `lang` is 'vi' only
 * when the Vietnamese name is shown, so screen readers pronounce it right.
 */
export function useStopName() {
  const { t } = useTranslation();
  return useCallback(
    (stop: TerrainStop) => {
      const name = t(
        `terrain.stops.${stop.id}` as "terrain.stops.vung-nui-phia-bac",
        { defaultValue: stop.name },
      );
      return { name, lang: name === stop.name ? "vi" : undefined };
    },
    [t],
  );
}

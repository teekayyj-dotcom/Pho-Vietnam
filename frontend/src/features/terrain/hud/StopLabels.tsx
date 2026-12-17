import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

import { type TerrainSceneApi, TERRAIN_STOPS } from "../contract";
import { useFrame } from "./useFrame";
import { useStopName } from "./useStopName";

/*
 * Soft place names beside each stop marker, like names brushed on a silk map: small tracked caps, low contrast,
 * a gentle ink halo instead of a chip. The active stop is clearer and a touch larger. Hà Nội and Nam Định sit
 * 75 km apart, so their labels take opposite sides.
 *
 * Per frame (scene loop, useFrame): one api.project per stop and a transform write, only when the position or
 * visibility actually changed. The stage size comes from a ResizeObserver, never from layout reads in the loop.
 */

const SIDE: Record<string, "left" | "right"> = {
  "vung-nui-phia-bac": "right",
  "ha-noi": "left",
  "nam-dinh": "right",
  "sai-gon": "right",
};
/** Gap (px) between the marker and its label. */
const GAP = 18;
/** How far (px) past the stage edge a marker may sit before its label hides. */
const EDGE = 8;

export interface StopLabelsProps {
  api: TerrainSceneApi | null;
  activeId: string | null;
  className?: string;
}

export function StopLabels({ api, activeId, className }: StopLabelsProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const size = useRef({ w: 0, h: 0 });
  /** Last written transform / visibility per label, to skip identical writes. */
  const last = useRef<{ t: string; on: boolean }[]>(
    TERRAIN_STOPS.map(() => ({ t: "", on: false })),
  );

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const ro = new ResizeObserver(([entry]) => {
      size.current = {
        w: entry.contentRect.width,
        h: entry.contentRect.height,
      };
    });
    ro.observe(root);
    return () => ro.disconnect();
  }, []);

  useFrame(
    api,
    () => {
      if (!api) return;
      const { w, h } = size.current;
      if (w === 0) return;
      for (let i = 0; i < TERRAIN_STOPS.length; i++) {
        const el = refs.current[i];
        if (!el) continue;
        const s = TERRAIN_STOPS[i];
        const p = api.project(s.lon, s.lat);
        const on =
          p.visible &&
          p.x > EDGE &&
          p.x < w - EDGE &&
          p.y > EDGE &&
          p.y < h - EDGE;
        const prev = last.current[i];
        if (on) {
          const t = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`;
          if (t !== prev.t) {
            el.style.transform = t;
            prev.t = t;
          }
        }
        if (on !== prev.on) {
          el.style.visibility = on ? "visible" : "hidden";
          prev.on = on;
        }
      }
    },
    api !== null,
  );

  const stopName = useStopName();

  return (
    <div
      ref={rootRef}
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-0 select-none",
        className,
      )}
    >
      {TERRAIN_STOPS.map((s, i) => {
        const label = stopName(s);
        const active = s.id === activeId;
        const left = SIDE[s.id] === "left";
        return (
          <div
            key={s.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            className="invisible absolute top-0 left-0 will-change-transform"
          >
            <span
              lang={label.lang}
              className={cn(
                "absolute top-0 -translate-y-1/2 font-caps text-[0.62rem] font-medium tracking-[0.24em] whitespace-nowrap uppercase md:text-[0.66rem]",
                "transition-[opacity,color,scale] duration-700 ease-out",
                left ? "right-0 origin-right" : "left-0 origin-left",
                active
                  ? "scale-[1.18] text-gold-pale opacity-100"
                  : "text-teal-wash opacity-55",
                // Phones: while a stop is open, only its own label shows, so the others never collide with the HUD.
                !active && activeId ? "max-md:opacity-0" : null,
              )}
              style={{
                ...(left ? { marginRight: GAP } : { marginLeft: GAP }),
                textShadow:
                  "0 0 12px rgb(11 53 64 / 0.95), 0 0 4px rgb(11 53 64 / 0.8)",
              }}
            >
              {label.name}
            </span>
          </div>
        );
      })}
    </div>
  );
}

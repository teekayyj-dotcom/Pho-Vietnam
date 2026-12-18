import { type RefObject, useLayoutEffect, useRef } from "react";

import { useTranslation } from "react-i18next";

import { cn } from "@/lib/utils";

import { type TerrainSceneApi, TERRAIN_STOPS } from "../contract";
import { useFrame } from "./useFrame";
import { useStopName } from "./useStopName";

/*
 * Place names beside each stop marker, with a pin on the spot itself (client feedback 2026-12-18: "make the province
 * names and where they are stand out more"): a gold dot ringed in cream with a slow ripple, and the name in tracked
 * caps on a soft dark chip so it reads over any part of the map. The active stop's pin and name are larger and
 * gold. Hà Nội and Nam Định sit 75 km apart, so their labels take opposite sides; a label that would run off the
 * screen takes the other side. A pin under the words of the readout (`avoid`), or under the header on phones,
 * hides with its label, so the two never print over each other.
 *
 * Each pin and its name are one button (client feedback 2026-12-18, "click the points on the map to explore the
 * phở"): `onSelect` takes the tour to that stop.
 *
 * Per frame (scene loop, useFrame): one api.project per stop and a transform write, only when the position or
 * visibility actually changed. The stage size, the label widths and the area to keep clear are measured outside
 * the loop (ResizeObserver, after each render), never read in it.
 */

const SIDE: Record<string, "left" | "right"> = {
  "vung-nui-phia-bac": "right",
  "ha-noi": "left",
  "nam-dinh": "right",
  "sai-gon": "right",
};
/** Gap (px) between the marker and its label (the label's ml-4 / mr-4). */
const GAP = 16;
/** How far (px) past the stage edge a marker may sit before its label hides. */
const EDGE = 8;
/** Phones (< 768 px): the fixed header's height (px), kept clear of pins. */
const PHONE_HEADER = 76;
/** Room (px) kept around the readout's words. */
const AVOID_PAD = 10;
/** The active label's scale: its width grows by as much. */
const ACTIVE_SCALE = 1.15;

export interface StopLabelsProps {
  api: TerrainSceneApi | null;
  activeId: string | null;
  /** A stop's pin or name was clicked. */
  onSelect?: (stopId: string) => void;
  /** The readout layer: pins under its words hide. */
  avoid?: RefObject<HTMLElement | null>;
  className?: string;
}

export function StopLabels({
  api,
  activeId,
  onSelect,
  avoid,
  className,
}: StopLabelsProps) {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLDivElement>(null);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const labelRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const size = useRef({ w: 0, h: 0 });
  /** Label widths (px, unscaled), and the box to keep clear (stage coordinates), measured outside the loop. */
  const widths = useRef<number[]>(TERRAIN_STOPS.map(() => 0));
  const clear = useRef<{ l: number; t: number; r: number; b: number } | null>(
    null,
  );
  /** Last written transform / visibility / side per label, to skip identical writes. */
  const last = useRef<{ t: string; on: boolean; side: string }[]>(
    TERRAIN_STOPS.map(() => ({ t: "", on: false, side: "" })),
  );

  // Label widths and the readout's box: again after every render (language, step) and on resize.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      widths.current = labelRefs.current.map((el) => el?.offsetWidth ?? 0);
      const words = avoid?.current?.firstElementChild;
      if (!words) {
        clear.current = null;
        return;
      }
      const a = words.getBoundingClientRect();
      const o = root.getBoundingClientRect();
      clear.current =
        a.width > 0
          ? {
              l: a.left - o.left - AVOID_PAD,
              t: a.top - o.top - AVOID_PAD,
              r: a.right - o.left + AVOID_PAD,
              b: a.bottom - o.top + AVOID_PAD,
            }
          : null;
    };
    measure();
    // The readout's words settle after their own render: measure once more on the next frame.
    const raf = requestAnimationFrame(measure);
    const ro = new ResizeObserver(([entry]) => {
      size.current = {
        w: entry.contentRect.width,
        h: entry.contentRect.height,
      };
      measure();
    });
    ro.observe(root);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  });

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
        const c = clear.current;
        const covered =
          (c !== null &&
            p.x > c.l &&
            p.x < c.r &&
            p.y > c.t &&
            p.y < c.b) ||
          (w < 768 && p.y < PHONE_HEADER);
        const on =
          p.visible &&
          !covered &&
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
          // Its own side, unless the label would run off the screen there.
          const lw = GAP + widths.current[i] * ACTIVE_SCALE;
          const want = SIDE[s.id] ?? "right";
          const side =
            want === "right" && p.x + lw > w - EDGE && p.x - lw > EDGE
              ? "left"
              : want === "left" && p.x - lw < EDGE && p.x + lw < w - EDGE
                ? "right"
                : want;
          if (side !== prev.side) {
            el.dataset.side = side;
            prev.side = side;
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
      className={cn(
        "pointer-events-none absolute inset-0 select-none",
        className,
      )}
    >
      {TERRAIN_STOPS.map((s, i) => {
        const label = stopName(s);
        const active = s.id === activeId;
        return (
          <button
            key={s.id}
            type="button"
            ref={(el) => {
              refs.current[i] = el;
            }}
            data-side={SIDE[s.id] ?? "right"}
            aria-label={t("terrain.goTo", { name: label.name })}
            aria-current={active ? "location" : undefined}
            onClick={() => onSelect?.(s.id)}
            className={cn(
              "group invisible absolute top-0 left-0 size-0 cursor-pointer outline-none will-change-transform",
              onSelect ? "pointer-events-auto" : null,
              // Phones: a label hidden while another stop is open is not a target either.
              !active && activeId ? "max-md:pointer-events-none" : null,
            )}
          >
            {/* The pin: where the stop is (a larger, invisible hit area around it) */}
            <span
              aria-hidden
              className={cn(
                "absolute top-0 left-0 -translate-1/2 transition-transform duration-700 ease-out",
                active ? "scale-125" : "scale-100",
              )}
            >
              <span className="absolute top-1/2 left-1/2 size-10 -translate-1/2 rounded-full" />
              <span className="absolute top-1/2 left-1/2 size-6 -translate-1/2 rounded-full border border-gold-pale/70 motion-safe:animate-ping" />
              <span className="block size-3 rounded-full border-2 border-cream bg-sand-gold shadow-[0_0_0_3px_rgb(11_53_64/0.45),0_0_14px_rgb(241_230_192/0.75)]" />
            </span>
            <span
              ref={(el) => {
                labelRefs.current[i] = el;
              }}
              lang={label.lang}
              aria-hidden
              className={cn(
                "absolute top-0 -translate-y-1/2 rounded-full bg-ink/55 px-2.5 py-1 font-caps text-[0.68rem] leading-none font-semibold tracking-[0.2em] whitespace-nowrap uppercase md:text-[0.78rem]",
                "transition-[opacity,color,scale,background-color] duration-700 ease-out",
                "group-hover:bg-ink/85 group-hover:text-gold-pale",
                "group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-gold-pale",
                "group-data-[side=left]:right-0 group-data-[side=left]:mr-4 group-data-[side=left]:origin-right",
                "group-data-[side=right]:left-0 group-data-[side=right]:ml-4 group-data-[side=right]:origin-left",
                active
                  ? "scale-[1.15] bg-ink/75 text-gold-pale opacity-100"
                  : "text-cream opacity-90",
                // Phones: while a stop is open, only its own label shows, so the others never collide with the HUD.
                !active && activeId ? "max-md:opacity-0" : null,
              )}
              style={{ textShadow: "0 0 8px rgb(11 53 64 / 0.9)" }}
            >
              {label.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}

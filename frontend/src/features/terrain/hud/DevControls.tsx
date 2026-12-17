import { type ReactNode, useId } from "react";

import { cn } from "@/lib/utils";

import type { TerrainParams } from "../contract";

/*
 * Bottom dev bar: tour navigation (Prev / Next / Overview / Auto) and the scene parameters. Kept small and flat
 * (no blur, no borders) so it does not compete with the HUD it previews.
 * English labels on purpose: this page never ships. The only HUD part that takes pointer events.
 */

const btn =
  "h-6 rounded-full px-2.5 text-[0.65rem] font-medium tracking-[0.08em] text-teal-wash/80 transition-colors hover:text-steam focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold aria-pressed:bg-steam/10 aria-pressed:text-gold-pale disabled:opacity-40";

interface SliderSpec {
  key: "exaggeration" | "contourInterval" | "contourOpacity" | "bloom";
  label: string;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
}

const SLIDERS: readonly SliderSpec[] = [
  {
    key: "exaggeration",
    label: "Exaggeration",
    min: 1,
    max: 30,
    step: 0.5,
    format: (v) => `×${v}`,
  },
  {
    key: "contourInterval",
    label: "Contour interval",
    min: 25,
    max: 400,
    step: 25,
    format: (v) => `${v} m`,
  },
  {
    key: "contourOpacity",
    label: "Contour opacity",
    min: 0,
    max: 1,
    step: 0.05,
    format: (v) => v.toFixed(2),
  },
  {
    key: "bloom",
    label: "Bloom",
    min: 0,
    max: 2,
    step: 0.05,
    format: (v) => v.toFixed(2),
  },
];

function Field({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children: ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="flex justify-between gap-3 text-[0.62rem] tracking-[0.12em] text-teal-wash/70 uppercase">
        <span>{label}</span>
        <span className="font-mono tracking-normal text-gold-pale normal-case">
          {value}
        </span>
      </span>
      {children}
    </label>
  );
}

export interface DevControlsProps {
  stepLabel: string;
  onPrev: () => void;
  onNext: () => void;
  onOverview: () => void;
  isOverview: boolean;
  auto: boolean;
  onAuto: (on: boolean) => void;
  params: TerrainParams;
  onParams: (p: Partial<TerrainParams>) => void;
  /** Shown as a badge: which scene is mounted. */
  sceneName: string;
  className?: string;
}

export function DevControls({
  stepLabel,
  onPrev,
  onNext,
  onOverview,
  isOverview,
  auto,
  onAuto,
  params,
  onParams,
  sceneName,
  className,
}: DevControlsProps) {
  const id = useId();

  return (
    <div
      className={cn(
        "pointer-events-auto flex max-w-[calc(100vw-1.5rem)] flex-col rounded-full bg-ink/85 px-2 py-1 font-sans text-teal-wash",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-center gap-0.5">
        <button
          type="button"
          className={btn}
          onClick={onPrev}
          aria-label="Previous dish (←)"
        >
          ← Prev
        </button>
        <span
          className="min-w-[12rem] px-1 text-center text-[0.7rem] text-gold-pale max-sm:hidden"
          lang="vi"
        >
          {stepLabel}
        </span>
        <button
          type="button"
          className={btn}
          onClick={onNext}
          aria-label="Next dish (→)"
        >
          Next →
        </button>
        <span className="mx-1 h-3 w-px bg-steam/15" />
        <button
          type="button"
          className={btn}
          aria-pressed={isOverview}
          onClick={onOverview}
        >
          Overview
        </button>
        <button
          type="button"
          className={btn}
          aria-pressed={auto}
          onClick={() => onAuto(!auto)}
        >
          Auto {auto ? "on" : "off"}
        </button>
        <details className="group relative">
          <summary
            className={cn(
              btn,
              "flex cursor-pointer list-none items-center select-none",
            )}
          >
            Params
          </summary>
          <div className="absolute right-0 bottom-[calc(100%+0.75rem)] grid w-[19rem] max-w-[calc(100vw-1.5rem)] gap-3 rounded-xl bg-ink/95 p-3.5">
            {SLIDERS.map((s) => (
              <Field
                key={s.key}
                label={s.label}
                value={s.format(params[s.key])}
              >
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={params[s.key]}
                  onChange={(e) =>
                    onParams({ [s.key]: Number(e.currentTarget.value) })
                  }
                  className="h-1 w-full cursor-pointer accent-gold"
                />
              </Field>
            ))}
            <label
              htmlFor={`${id}-prov`}
              className="flex items-center gap-2 text-[0.62rem] tracking-[0.12em] uppercase"
            >
              <input
                id={`${id}-prov`}
                type="checkbox"
                checked={params.showProvinces}
                onChange={(e) =>
                  onParams({ showProvinces: e.currentTarget.checked })
                }
                className="accent-gold"
              />
              Province borders
            </label>
          </div>
        </details>
        <span className="ml-1 px-1.5 text-[0.6rem] text-teal-wash/45 max-sm:hidden">
          {sceneName}
        </span>
      </div>
    </div>
  );
}

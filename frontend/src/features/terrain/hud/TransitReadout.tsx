import { type RefObject, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";

import { gsap } from "@/lib/gsap";
import { prefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

import { TERRAIN_BEATS, TERRAIN_STOPS } from "../contract";
import { JOURNEY_KM, LEG_KM, type TourStep } from "../tour";
import { useStopName } from "./useStopName";

/*
 * Editorial readout, "ink wash on silk": the place in the script face (Great Vibes; Noto Sans Thai in Thai), then
 * one warm sentence in Montserrat with the distance folded into it ("242 km south — from the stone highlands to
 * the old capital"). No coordinates, no transit numbers.
 *
 * The number belongs to the STOP: the leg the camera just flew (real great-circle km from tour.ts), counted gently
 * over the flight, holding while the tour steps through the dishes of one stop. At the first stop there is no leg
 * behind us, so it reads the whole road ahead (JOURNEY_KM); the overview reads "1,391 km · 4 lands · 7 bowls".
 */

const KM_TOKEN = "⁣KM⁣";
const LOCALE: Record<string, string> = {
  en: "en-US",
  vi: "vi-VN",
  th: "th-TH",
};

type LegKey = "terrain.legs.ha-noi";

/** Fade the element in, rising a few px, whenever `key` changes (not on mount). */
function useSoftIn(
  ref: RefObject<HTMLElement | null>,
  key: string,
  delay: number,
) {
  const first = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (first.current) {
      first.current = false;
      return;
    }
    if (!el || prefersReducedMotion()) return;
    const tween = gsap.fromTo(
      el,
      { autoAlpha: 0, y: 6 },
      { autoAlpha: 1, y: 0, duration: 0.9, ease: "sine.out", delay },
    );
    return () => {
      tween.kill();
      gsap.set(el, { clearProps: "opacity,visibility,transform" });
    };
  }, [ref, key, delay]);
}

export interface TransitReadoutProps {
  step: TourStep;
  /** Seconds the count takes (the camera flight). Only used when the number changes, i.e. a new stop. */
  duration: number;
  /** Alignment from md up (phones are always left-aligned). Default 'end'. */
  align?: "start" | "end";
  className?: string;
}

export function TransitReadout({
  step,
  duration,
  align = "end",
  className,
}: TransitReadoutProps) {
  const { t, i18n } = useTranslation();
  const stopName = useStopName();
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? "en").split("-")[0];
  const fmt = useMemo(
    () =>
      new Intl.NumberFormat(LOCALE[lang] ?? "en-US", {
        maximumFractionDigits: 0,
      }),
    [lang],
  );
  const fmtRef = useRef(fmt);

  const overview = !step.stop;
  const km =
    overview || step.stopIndex === 0 ? JOURNEY_KM : LEG_KM[step.stopIndex];
  const stopLabel = step.stop ? stopName(step.stop) : null;
  const title = stopLabel ? stopLabel.name : t("terrain.title");
  const sentence = overview
    ? t("terrain.overview", {
        km: KM_TOKEN,
        lands: TERRAIN_STOPS.length,
        bowls: TERRAIN_BEATS.length,
      })
    : t(`terrain.legs.${step.stop?.id}` as LegKey, {
        km: KM_TOKEN,
        defaultValue: `${KM_TOKEN} km`,
      });
  const [before = "", after = ""] = sentence.split(KM_TOKEN);

  const titleRef = useRef<HTMLParagraphElement>(null);
  const lineRef = useRef<HTMLParagraphElement>(null);
  const numberRef = useRef<HTMLSpanElement>(null);
  const shown = useRef({ v: km });
  const durationRef = useRef(duration);
  // Declared before the count effect, so the count reads this commit's flight time and number format.
  useEffect(() => {
    durationRef.current = duration;
    fmtRef.current = fmt;
  }, [duration, fmt]);

  // Count to the new leg; only when the number changes (a new stop). Writes the text node: no React render per tick.
  // The box keeps the wider of the two widths while counting, so the sentence after it never jitters.
  useEffect(() => {
    const el = numberRef.current;
    if (!el) return;
    const counter = shown.current;
    const write = () => {
      el.textContent = fmtRef.current.format(Math.round(counter.v));
    };
    const settle = () => {
      write();
      el.style.minWidth = "";
    };
    const d = Math.min(durationRef.current, 3.2);
    if (
      prefersReducedMotion() ||
      d <= 0 ||
      Math.round(counter.v) === Math.round(km)
    ) {
      counter.v = km;
      settle();
      return;
    }
    const widest = Math.max(
      fmtRef.current.format(counter.v).length,
      fmtRef.current.format(km).length,
    );
    el.style.minWidth = `${widest}ch`;
    write();
    const tween = gsap.to(counter, {
      v: km,
      duration: d,
      ease: "sine.inOut",
      onUpdate: write,
      onComplete: settle,
    });
    return () => {
      tween.kill();
    };
  }, [km]);

  // A language switch re-formats the figure in place.
  useEffect(() => {
    const el = numberRef.current;
    if (el && !el.style.minWidth)
      el.textContent = fmt.format(Math.round(shown.current.v));
  }, [fmt]);

  useSoftIn(titleRef, title, 0.1);
  useSoftIn(lineRef, sentence, 0.25);

  return (
    <div
      className={cn(
        "pointer-events-none relative isolate flex flex-col items-start text-left select-none",
        align === "end" && "md:items-end md:text-right",
        className,
      )}
      style={{
        textShadow:
          "0 1px 18px rgb(11 53 64 / 0.85), 0 0 3px rgb(11 53 64 / 0.5)",
      }}
    >
      {/* Ink wash behind the words: a soft pool, no edges. Static, painted once. */}
      <div
        aria-hidden
        className="absolute -inset-x-[18%] -inset-y-[55%] -z-10"
        style={{
          background:
            "radial-gradient(closest-side, rgb(11 53 64 / 0.62), rgb(11 53 64 / 0.38) 55%, rgb(11 53 64 / 0.12) 80%, transparent)",
        }}
      />
      <p
        ref={titleRef}
        lang={stopLabel?.lang}
        className={cn(
          "font-script leading-[1.1] text-gold-pale",
          overview
            ? "text-[clamp(2.4rem,5.5vw,4.25rem)]"
            : "text-[clamp(2rem,4vw,3.25rem)]",
          "[:root:lang(th)_&]:font-medium [:root:lang(th)_&]:text-[clamp(1.5rem,3vw,2.25rem)]",
        )}
      >
        {title}
      </p>
      <p
        ref={lineRef}
        className={cn(
          "mt-1.5 max-w-[24rem] font-sans text-[0.8125rem] leading-[1.6] font-light text-pretty text-steam/90 md:mt-2 md:text-[0.95rem]",
          overview && "md:max-w-[30rem] md:text-base",
        )}
      >
        {before}
        <span
          ref={numberRef}
          className="inline-block text-right font-medium text-gold-pale"
          style={{ fontVariantNumeric: "tabular-nums lining-nums" }}
        />
        {after}
      </p>
    </div>
  );
}

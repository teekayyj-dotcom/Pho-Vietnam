import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";

import ribbonWave from "@/assets/identity/ribbon-wave.png";
import chefPhoto from "@/assets/people/chef-quan.jpg";
import { hostedPhoto } from "@/content/dishPhotos";
import { LangRuns } from "@/features/journey/panels/LangRuns";
import { EXIT_DIM_DONE, EXIT_SVH } from "@/features/terrain/useScrollTour";
import { KitchenMedia } from "@/features/kitchen/KitchenMedia";
import { KitchenNav } from "@/features/kitchen/KitchenNav";
import {
  DARK_TONES,
  INTRO_W,
  SPICE_PHOTOS,
  STAGES,
  type PanelTone,
  type StageItem,
  type StagePanel,
} from "@/features/kitchen/stages";
import {
  BOWL_STEAM,
  createAmbientGroup,
  drawSteamIn,
  hideSteam,
  SteamRibbons,
  steamDrift,
} from "@/features/steam";
import { EASE, gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { isLowEndDevice } from "@/lib/motion";
import { stripLangTags } from "@/lib/text";
import { cn } from "@/lib/utils";

import "@/features/kitchen/kitchen.css";

/** Same condition as kitchen.css's horizontal-strip block. */
const HORIZONTAL =
  "(min-width: 1024px) and (prefers-reduced-motion: no-preference)";
const STACKED =
  "(max-width: 1023.98px) and (prefers-reduced-motion: no-preference)";

/**
 * Desktop way in (after the map): during the map's exit (EXIT_SVH of scroll, the section overlaps the map's end by
 * that much plus a screen) the map first dims into teal-night (the first EXIT_DIM_DONE of it), then the opening
 * panel, the same colour, slides in from the left over it, then holds still at full screen for HOLD_SVH of scroll
 * before the strip moves on.
 */
const HOLD_SVH = 45;

/** Where the header's logo and its links sit, as fractions of the screen width (desktop). */
const HEADER_START: [number, number] = [0, 0.11];
const HEADER_END: [number, number] = [0.76, 1];
const SLIDE_EASE = "sine.inOut";

/** Parallax depth of the strip's items by kind (media: see the strip code). */
const DEPTH: Record<string, number> = {
  text: -0.22,
  caption: -0.15,
  line: -0.18,
  quote: -0.2,
  closing: -0.2,
  spices: 0.25,
};
/**
 * Parallax reach (design px) at depth 1. Kept small enough that two neighbours never meet: the canvas leaves
 * 30–60 px between them, the most two drift apart is ~35 px. Media frames also rise a little (all together).
 */
const DRIFT = 100;
const MEDIA_RISE = 28;

/**
 * The opening panel's right half (desktop): three dish photos, layered, in design px from the panel's right edge
 * and top (canvas 900 tall). `narrow`: left out on screens narrower than 3 : 2, where it would meet the words.
 * Photos: the client's styled shots (R2 `dish-media/`, see content/dishMedia.ts): phở tái from above, the phở cuốn
 * set under the coloured noodle sheets, phở bò Hà Nội on a bamboo mat.
 */
const INTRO_PHOTOS = [
  {
    id: "a",
    photo: hostedPhoto("dish-media/tai-bowl-portrait", [640, 1024, 1600], 2133),
    r: 120,
    t: 150,
    w: 380,
    h: 500,
  },
  {
    id: "b",
    photo: hostedPhoto("dish-media/cuon-set", [640, 1024, 1600], 1163),
    r: 440,
    t: 470,
    w: 250,
    h: 190,
    narrow: false,
  },
  {
    id: "c",
    photo: hostedPhoto("dish-media/ha-noi-bowl", [640, 1024, 1600], 1600),
    r: 40,
    t: 560,
    w: 220,
    h: 260,
  },
] as const;

/** Tilt (degrees) each intro photo frame comes in with, then levels out. */
const INTRO_TILT = [-7, 6, -9];

/** Cloth ripple on the opening panel's front ribbon while it flies in (as HeroIntroSection's silk). */
const RIPPLE_ID = "kitchen-silk-ripple";

/** The glint's container is masked to the ribbon artwork, so the gold band only lights the silk. */
const GLINT_MASK = {
  maskImage: `url(${ribbonWave})`,
  maskSize: "100% 100%",
  maskRepeat: "no-repeat",
  WebkitMaskImage: `url(${ribbonWave})`,
  WebkitMaskSize: "100% 100%",
  WebkitMaskRepeat: "no-repeat",
} as CSSProperties;

/** An item reveals when its leading edge crosses this fraction of the screen (canvas: 78% across, 85% down). */
const H_START = 0.78;
/** Smoothing (s) of the strip, and of everything placed along it so it stays in step. */
const STRIP_SCRUB = 1;
const V_START = "top 85%";

const TONE: Record<
  PanelTone,
  { bg: string; title: string; body: string; kicker: string; numeral: string }
> = {
  cream: {
    bg: "bg-cream",
    title: "text-ink",
    body: "text-ink-soft",
    kicker: "text-plum",
    numeral: "text-sand-gold/30",
  },
  sand: {
    bg: "bg-sand-light",
    title: "text-ink",
    body: "text-ink-soft",
    kicker: "text-plum",
    numeral: "text-sand-gold/30",
  },
  teal: {
    bg: "bg-teal-deep",
    title: "text-steam",
    body: "text-gold-pale",
    kicker: "text-gold",
    numeral: "text-gold/14",
  },
  night: {
    bg: "bg-teal-night",
    title: "text-steam",
    body: "text-gold-pale",
    kicker: "text-gold",
    numeral: "text-gold/14",
  },
};

/** Custom properties for kitchen.css (unitless design px and the stacked grid). */
function vars(
  entries: Record<string, string | number | undefined>,
): CSSProperties {
  const style: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(entries))
    if (value !== undefined) style[`--${key}`] = value;
  return style as CSSProperties;
}

/** Typed `t` takes literal keys only; the stage keys are built from ids. */
type LooseT = (key: string, options?: Record<string, unknown>) => string;

/*
 * "In the kitchen": the five steps of making phở, told as a story right after the map journey
 * (approved canvas, 2026-12-15).
 *
 * Desktop with motion: the section overlaps the end of the map and pins while the map is still on screen; its
 * opening panel (full screen wide) slides in from the left once the map has dimmed to its colour, holds still,
 * then the vertical scroll slides a strip of six panels sideways (intro + five steps). Everything moves with the
 * scroll, in the silk section's vocabulary (HeroIntroSection): silk ribbons fly in and weave through the panels,
 * frames level out of a tilt and open through a feathered edge, titles rise word by word into focus, glints run
 * along the silk and across the photos (see `stripEntrances`); items drift in depth, the big step numbers slower
 * than the strip, steam draws itself over the broth pot. Phones, tablets and reduced motion: the same panels stacked
 * down the page, revealed as they scroll in (reduced motion: no animation, everything visible).
 *
 * The header follows the panel under the middle of the screen (the strip has several under it at once).
 */
export function KitchenSection() {
  const { t } = useTranslation("kitchen");
  const tk = t as unknown as LooseT;
  const rootRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  // Click navigation (KitchenNav): where each panel is fully in view. Stacked by default; the desktop strip
  // replaces it while it is set up.
  const panelTops = useCallback(() => {
    const root = rootRef.current;
    if (!root) return [];
    // Stacked, the fixed header sits over the top of the screen: stop the panel just under it.
    const header = document.querySelector("header")?.offsetHeight ?? 0;
    return Array.from(
      root.querySelectorAll<HTMLElement>("[data-kitchen-panel]"),
      (p) => p.getBoundingClientRect().top + window.scrollY - header,
    );
  }, []);
  const targetsRef = useRef<() => number[]>(panelTops);
  const afterSection = useCallback(() => {
    const root = rootRef.current;
    return root ? root.getBoundingClientRect().bottom + window.scrollY : null;
  }, []);
  const [horizontal, setHorizontal] = useState(
    () =>
      typeof window !== "undefined" && window.matchMedia(HORIZONTAL).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(HORIZONTAL);
    const on = () => setHorizontal(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  useGSAP(
    () => {
      const root = rootRef.current;
      const pin = pinRef.current;
      const shell = shellRef.current;
      const track = trackRef.current;
      if (!root || !pin || !shell || !track) return;

      const panels = gsap.utils.toArray<HTMLElement>(
        "[data-kitchen-panel]",
        root,
      );
      const steam = root.querySelector<SVGSVGElement>("[data-kitchen-steam]");

      const mm = gsap.matchMedia();

      // ── Desktop: pinned horizontal strip.
      mm.add(HORIZONTAL, () => {
        const distance = () =>
          Math.max(0, track.scrollWidth - window.innerWidth);
        // Blur (coming into focus) costs a filter pass per frame: left out on low-end devices.
        const soft = !isLowEndDevice();
        const blur = (px: number) => (soft ? `blur(${px}px)` : "none");

        // The panels' own header marks would all sit under the header at once, so the section carries one: the
        // header stays transparent all along the strip (no bar, the whole screen stays open, as over the map), and
        // only its logo (start) and links (end) take the colours of the panel right behind them, light over the
        // dark panels, dark over the cream ones. Read from where the track actually is (the scrub lags the scroll).
        const marks = panels.map((p) => p.getAttribute("data-header-theme"));
        panels.forEach((p) => p.removeAttribute("data-header-theme"));
        root.setAttribute("data-header-theme", "stage");
        const sideOf = (from: number, to: number) =>
          panels.every(
            (panel, i) =>
              panel.offsetLeft >= to ||
              panel.offsetLeft + panel.offsetWidth <= from ||
              marks[i] === "stage",
          )
            ? "stage"
            : "mist";
        const mark = (attr: string, value: string) => {
          if (root.getAttribute(attr) !== value) root.setAttribute(attr, value);
        };
        const sides = () => {
          const left = -Number(gsap.getProperty(track, "x"));
          const w = window.innerWidth;
          mark(
            "data-header-theme-start",
            sideOf(left + HEADER_START[0] * w, left + HEADER_START[1] * w),
          );
          mark(
            "data-header-theme-end",
            sideOf(left + HEADER_END[0] * w, left + HEADER_END[1] * w),
          );
        };
        sides();

        // The way in: pinned while the map is still on screen (the section overlaps its end, see kitchen.css). The
        // map dims first, then the strip slides in from the left over the same colour, then holds. The slide and the
        // hold both scale with the screen height, so their ratio is fixed.
        // One pin covers the way in and the strip (two pins of the same element hand over with a jump), and the
        // two animations read their scroll ranges from it.
        const slideLength = () =>
          ((EXIT_SVH + HOLD_SVH) / 100) * window.innerHeight;
        const pinST = ScrollTrigger.create({
          id: "kitchen-pin",
          trigger: pin,
          pin,
          start: "top top",
          end: () => `+=${slideLength() + distance()}`,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        });
        // Only the opening panel slides in: the panels behind it would follow it onto the screen, so they stay
        // hidden until it fills the screen (they are off screen by then). Read from where the shell is, on every
        // update and refresh (a tween of `visibility` is undone by the refresh revert).
        const trailing = panels.slice(1);
        let trailingShown: boolean | null = null;
        const trail = () => {
          const shown = Number(gsap.getProperty(shell, "x")) >= -0.5;
          if (shown === trailingShown) return;
          trailingShown = shown;
          for (const p of trailing) p.style.visibility = shown ? "" : "hidden";
        };
        const lead = EXIT_DIM_DONE * EXIT_SVH;
        const slide = (1 - EXIT_DIM_DONE) * EXIT_SVH;
        gsap
          .timeline({
            onUpdate: trail,
            scrollTrigger: {
              id: "kitchen-slide-in",
              start: () => pinST.start,
              end: () => pinST.start + slideLength(),
              scrub: true,
              invalidateOnRefresh: true,
              onRefresh: trail,
            },
          })
          .to({}, { duration: lead })
          .fromTo(
            shell,
            { x: () => -window.innerWidth },
            {
              x: 0,
              ease: SLIDE_EASE,
              duration: slide,
              immediateRender: true,
            },
          )
          .to({}, { duration: HOLD_SVH }, lead + slide);
        // The opening panel appears with the scroll, in the silk section's vocabulary (HeroIntroSection), all
        // within the slide and the first part of the hold so it is complete before the strip moves:
        // - two silk ribbons fly in from both sides with a tilt that levels out, opening along their length through
        //   a feathered edge, the front one rippling like cloth until it lands; a gold glint runs along it during
        //   the hold;
        // - the script line opens from the left through the same feathered edge, the kicker's letters close up,
        //   the title rises word by word out of its own line while it comes into focus, then the lead and the cue;
        // - once the panel has landed, the photo frames open upwards one by one, tilted, levelling out, while the
        //   photos settle and come into focus (earlier, the photos would lead: the panel's right edge comes in
        //   first).
        // Its own timeline over the same scroll, never invalidated (no size-dependent values: offsets in % of
        // each element): a refresh then never reverts the tweens that have not started yet to their shown state.
        const intro = panels[0];
        const iq = gsap.utils.selector(intro);
        const at = lead + slide * 0.3;
        const fly = slide * 0.75 + HOLD_SVH * 0.3;
        const appear = gsap
          .timeline({
            defaults: { ease: "power3.out" },
            scrollTrigger: {
              id: "kitchen-intro-appear",
              start: () => pinST.start,
              end: () => pinST.start + slideLength(),
              scrub: true,
            },
          })
          .to({}, { duration: lead + slide + HOLD_SVH }, 0)
          // Ribbons: the front one from the left (its right end leads), the faint back one from the right.
          .fromTo(
            iq('[data-ribbon="front"] [data-silk-enter]'),
            {
              xPercent: -45,
              yPercent: 18,
              rotate: -7,
              transformOrigin: "100% 50%",
            },
            {
              xPercent: 0,
              yPercent: 0,
              rotate: 0,
              ease: "expo.out",
              duration: fly,
            },
            lead + slide * 0.12,
          )
          .fromTo(
            iq('[data-ribbon="front"] [data-silk-enter]'),
            { "--silk-reveal": 0, autoAlpha: 0 },
            {
              "--silk-reveal": 135,
              autoAlpha: 1,
              ease: "power1.out",
              duration: fly * 0.7,
            },
            lead + slide * 0.12,
          )
          .fromTo(
            iq('[data-ribbon="back"] [data-silk-enter]'),
            {
              xPercent: 40,
              yPercent: -16,
              rotate: 6,
              transformOrigin: "0% 50%",
            },
            {
              xPercent: 0,
              yPercent: 0,
              rotate: 0,
              ease: "expo.out",
              duration: fly,
            },
            lead + slide * 0.3,
          )
          .fromTo(
            iq('[data-ribbon="back"] [data-silk-enter]'),
            { "--silk-reveal": 0, autoAlpha: 0 },
            {
              "--silk-reveal": 135,
              autoAlpha: 1,
              ease: "power1.out",
              duration: fly * 0.7,
            },
            lead + slide * 0.3,
          )
          .fromTo(
            iq('[data-ribbon="front"] [data-glint]'),
            { xPercent: -130 },
            { xPercent: 330, ease: "power1.inOut", duration: HOLD_SVH * 0.6 },
            lead + slide + HOLD_SVH * 0.08,
          )
          // Words.
          .fromTo(
            iq(".kitchen-intro-script"),
            { "--reveal": 0, xPercent: -8, filter: blur(8) },
            {
              "--reveal": 135,
              xPercent: 0,
              filter: blur(0),
              ease: "power2.out",
              duration: slide * 0.5,
            },
            at,
          )
          .fromTo(
            iq(".kitchen-intro-copy > .kitchen-kicker:not(.kitchen-cue)"),
            { autoAlpha: 0, letterSpacing: "0.8em" },
            { autoAlpha: 1, letterSpacing: "0.2em", duration: slide * 0.4 },
            at + slide * 0.08,
          )
          .fromTo(
            iq("#kitchen-title"),
            { filter: blur(16) },
            { filter: blur(0), ease: "power1.out", duration: slide * 0.5 },
            at + slide * 0.12,
          )
          .fromTo(
            iq("#kitchen-title [data-word]"),
            { yPercent: 120, rotate: 9, transformOrigin: "0% 100%" },
            {
              yPercent: 0,
              rotate: 0,
              duration: slide * 0.3,
              stagger: slide * 0.045,
            },
            at + slide * 0.12,
          )
          .fromTo(
            iq(".kitchen-intro-lead"),
            { autoAlpha: 0, yPercent: 20, filter: blur(10) },
            {
              autoAlpha: 1,
              yPercent: 0,
              filter: blur(0),
              duration: slide * 0.35,
            },
            at + slide * 0.4,
          )
          .fromTo(
            iq(".kitchen-cue"),
            { autoAlpha: 0, xPercent: -10 },
            { autoAlpha: 1, xPercent: 0, duration: slide * 0.3 },
            at + slide * 0.55,
          )
          // Photos.
          .fromTo(
            iq("[data-intro-frame]"),
            {
              clipPath: "inset(100% 0% 0% 0%)",
              yPercent: 22,
              rotate: (i: number) => INTRO_TILT[i] ?? 0,
            },
            {
              clipPath: "inset(0% 0% 0% 0%)",
              yPercent: 0,
              rotate: 0,
              ease: "expo.out",
              duration: HOLD_SVH * 0.36,
              stagger: HOLD_SVH * 0.1,
            },
            lead + slide,
          )
          .fromTo(
            iq("[data-intro-photo]"),
            { scale: 1.35, filter: blur(14) },
            {
              scale: 1,
              filter: blur(0),
              ease: "power2.out",
              duration: HOLD_SVH * 0.45,
              stagger: HOLD_SVH * 0.1,
            },
            lead + slide,
          );
        // The front ribbon ripples while it flies: noise displaces it, and the folds stretch out and die down as it
        // lands; the filter is dropped once flat. Never on low-end devices (the filter re-rasterises the ribbon).
        const silk = iq<HTMLImageElement>('[data-ribbon="front"] img')[0];
        const filter = intro.querySelector(`#${RIPPLE_ID}`);
        const turbulence = filter?.querySelector("feTurbulence");
        const displacement = filter?.querySelector("feDisplacementMap");
        if (soft && silk && turbulence && displacement) {
          const cloth = { scale: 70, fx: 0.0035, fy: 0.022 };
          const write = () => {
            const on = cloth.scale > 0.5;
            silk.style.filter = on ? `url(#${RIPPLE_ID})` : "";
            if (!on) return;
            displacement.setAttribute("scale", cloth.scale.toFixed(1));
            turbulence.setAttribute(
              "baseFrequency",
              `${cloth.fx.toFixed(5)} ${cloth.fy.toFixed(5)}`,
            );
          };
          appear.fromTo(
            cloth,
            { scale: 70, fx: 0.0035, fy: 0.022 },
            {
              scale: 0,
              fx: 0.0012,
              fy: 0.006,
              ease: "power2.out",
              duration: fly * 0.7,
              onUpdate: write,
            },
            lead + slide * 0.12,
          );
        }
        trail();

        const stripStart = () => pinST.start + slideLength();
        // A panel is fully in view once the track has brought its left edge to the screen's left edge.
        targetsRef.current = () =>
          panels.map((p) => Math.min(pinST.end, stripStart() + p.offsetLeft));
        gsap.to(track, {
          x: () => -distance(),
          ease: "none",
          onUpdate: sides,
          scrollTrigger: {
            id: "kitchen-strip",
            start: stripStart,
            end: () => pinST.end,
            scrub: STRIP_SCRUB,
            invalidateOnRefresh: true,
          },
        });

        // Everything on the strip is placed by scroll position, not by a trigger measured on screen: the strip
        // moves 1:1 with the scroll after `stripStart`, so an element's edge is at a given point of the screen at
        // stripStart + its place in the track (layout, untouched by any transform) − that point. (Measured, as
        // with `containerAnimation`, it would be off by a screen whenever ScrollTrigger measures while the strip
        // is still slid out to the left, as on load.) The same smoothing as the strip, so they stay in step.
        const place: Place = (target, [fromEdge, from], [toEdge, to]) => {
          // SVG has no offsets: its nearest HTML box stands in for it.
          let el: Element | null = target;
          while (el && !(el instanceof HTMLElement)) el = el.parentElement;
          const box = el as HTMLElement | null;
          const leftOf = () => {
            let x = 0;
            for (
              let n = box;
              n && n !== track;
              n = n.offsetParent as HTMLElement | null
            )
              x += n.offsetLeft;
            return x;
          };
          const at = (edge: Edge, f: number) => () =>
            stripStart() +
            leftOf() +
            (edge === "right" ? (box?.offsetWidth ?? 0) : 0) -
            f * window.innerWidth;
          return {
            start: at(fromEdge, from),
            end: at(toEdge, to),
            scrub: STRIP_SCRUB,
          };
        };
        // While an element crosses the screen, from its left edge on the right to its right edge on the left.
        const across = (el: Element): ScrollTrigger.Vars => ({
          ...place(el, ["left", 1], ["right", 0]),
          invalidateOnRefresh: true,
        });
        // Every item, the silk through the panels and the step numbers appear with the scroll as they come in from
        // the right (the opening panel's appear with the slide-in above).
        stripEntrances(root, place, blur);

        // Step numbers drift slower than the strip. The last panel never leaves the screen (the strip ends with it
        // in full view), so its number drifts only until then and comes to rest where it was placed.
        const u = () => window.innerHeight / 900;
        const numerals = gsap.utils.toArray<HTMLElement>(
          "[data-kitchen-numeral]",
          root,
        );
        numerals.forEach((numeral, i) => {
          const panel = numeral.parentElement ?? numeral;
          const last = i === numerals.length - 1;
          gsap.fromTo(
            numeral,
            { x: () => -200 * u() },
            {
              x: () => (last ? 0 : 200 * u()),
              ease: "none",
              scrollTrigger: last
                ? {
                    ...place(panel, ["left", 1], ["right", 1]),
                    invalidateOnRefresh: true,
                  }
                : across(panel),
            },
          );
        });

        // Depth along the strip: each item drifts against the strip by its own amount while it crosses the screen,
        // so the panel reads in layers. Positive = faster than the strip (near: the side photos), negative = slower
        // (far: the words). On the item's own `x` / `y` (the entrances use xPercent, yPercent and rotate).
        gsap.utils
          .toArray<HTMLElement>(
            ".kitchen-panel:not(.kitchen-intro) .kitchen-item",
            root,
          )
          .forEach((el) => {
            const kind = el.dataset.kind ?? "";
            const media = kind === "media";
            const depth = media
              ? el.dataset.reveal === "slide"
                ? 0.35
                : 0.12
              : (DEPTH[kind] ?? 0);
            if (!depth) return;
            const rise = media ? MEDIA_RISE : 0;
            gsap.fromTo(
              el,
              { x: () => depth * DRIFT * u(), y: () => rise * u() },
              {
                x: () => -depth * DRIFT * u(),
                y: () => -rise * u(),
                ease: "none",
                scrollTrigger: across(el),
              },
            );
          });
        // Inside each frame the picture slides the other way, a little larger than the frame (its entrance settles
        // it at 1.16): a window onto it.
        gsap.utils
          .toArray<HTMLElement>(
            '[data-kind="media"] > div > :first-child',
            root,
          )
          .forEach((inner) => {
            gsap.fromTo(
              inner,
              { xPercent: -7 },
              {
                xPercent: 7,
                ease: "none",
                scrollTrigger: across(inner.parentElement ?? inner),
              },
            );
          });
        // The spices turn and bob out of step as they pass.
        gsap.utils
          .toArray<HTMLElement>(".kitchen-spice-frame", root)
          .forEach((frame, i) => {
            const dir = i % 2 ? -1 : 1;
            gsap.fromTo(
              frame,
              { rotation: -28 * dir, y: () => 26 * dir * u() },
              {
                rotation: 28 * dir,
                y: () => -26 * dir * u(),
                ease: "none",
                scrollTrigger: across(frame),
              },
            );
          });

        const ambient = steam
          ? playSteam(steam, {
              start: place(steam, ["left", H_START], ["left", 0]).start,
            })
          : null;

        // Once landed, the silk never quite rests: every ribbon sways on its own (the opening two against each
        // other, as in the silk section); the strip's ribbons gently, so their joins stay close.
        const sway = createAmbientGroup(root, "kitchen-silk");
        sway.add(
          ...silkSway(iq('[data-ribbon="front"] [data-silk-drift]'), {
            dir: 1,
            amp: 1,
            period: 1,
          }),
          ...silkSway(iq('[data-ribbon="back"] [data-silk-drift]'), {
            dir: -1,
            amp: 1.2,
            period: 1.15,
          }),
        );
        gsap.utils
          .toArray<HTMLElement>(".kitchen-silk [data-silk-drift]", root)
          .forEach((drift, i) => {
            sway.add(
              ...silkSway(drift, {
                dir: i % 2 ? -1 : 1,
                amp: 0.45,
                period: 1.1 + i * 0.07,
              }),
            );
          });
        sway.start();

        return () => {
          ambient?.kill();
          sway.kill();
          if (silk) silk.style.filter = "";
          panels.forEach((p, i) => {
            const mark = marks[i];
            if (mark) p.setAttribute("data-header-theme", mark);
          });
          root.removeAttribute("data-header-theme");
          for (const p of trailing) p.style.visibility = "";
          root.removeAttribute("data-header-theme-start");
          root.removeAttribute("data-header-theme-end");
          targetsRef.current = panelTops;
        };
      });

      // ── Phones and tablets: stacked panels.
      mm.add(STACKED, () => {
        reveal(
          root,
          (el) => ({
            trigger: el,
            start: V_START,
            toggleActions: "play none none none",
          }),
          "bottom",
        );

        const ambient = steam
          ? playSteam(steam, { trigger: steam, start: "top 75%" })
          : null;
        return () => ambient?.kill();
      });
    },
    { scope: rootRef },
  );

  return (
    <section
      ref={rootRef}
      id="kitchen"
      aria-labelledby="kitchen-title"
      className="kitchen relative"
      style={{ "--kitchen-overlap": `${EXIT_SVH}svh` } as CSSProperties}
    >
      <div ref={pinRef} className="kitchen-pin">
        <div ref={shellRef} className="kitchen-shell">
          <div ref={trackRef} className="kitchen-track">
            <IntroPanel />
            {STAGES.map((panel, i) => (
              <StagePanelView key={panel.id} panel={panel} n={i + 1} tk={tk} />
            ))}
          </div>
          {horizontal ? (
            <KitchenNav
              variant="strip"
              targets={targetsRef}
              after={afterSection}
            />
          ) : null}
        </div>
      </div>
      {/* Stacked: the controls ride at the foot of the screen while the section is on it */}
      {!horizontal ? (
        <div className="pointer-events-none sticky bottom-0 z-20 h-0">
          <KitchenNav
            variant="stacked"
            targets={targetsRef}
            after={afterSection}
            className="absolute right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))]"
          />
        </div>
      ) : null}
    </section>
  );
}

/* ------------------------------------------------------------------------------ motion helpers */

type TriggerVars = ScrollTrigger.Vars;
type Edge = "left" | "right";
/** Desktop strip: a scrubbed scroll range, from one edge of `el` at a fraction of the screen width to another. */
type Place = (
  el: Element,
  from: [Edge, number],
  to: [Edge, number],
) => TriggerVars;

/**
 * Entrance of every `[data-reveal]` element (hidden here, in JS, so it shows without it and under reduced
 * motion). `wipe` opens toward the strip's direction: from the left edge on desktop, from the bottom when stacked.
 */
function reveal(
  root: HTMLElement,
  trigger: (el: HTMLElement) => TriggerVars,
  wipeFrom: "left" | "bottom",
) {
  const closed =
    wipeFrom === "left" ? "inset(0% 100% 0% 0%)" : "inset(100% 0% 0% 0%)";
  const horizontal = wipeFrom === "left";
  gsap.utils.toArray<HTMLElement>("[data-reveal]", root).forEach((el) => {
    const delay = Number(el.dataset.delay ?? 0);
    const scrollTrigger = trigger(el);
    switch (el.dataset.reveal) {
      case "wipe":
        gsap.fromTo(
          el,
          { clipPath: closed },
          {
            clipPath: "inset(0% 0% 0% 0%)",
            duration: 1.4,
            ease: "power2.inOut",
            delay,
            scrollTrigger,
          },
        );
        break;
      case "slide":
        gsap.from(el, {
          autoAlpha: 0,
          // xPercent, so it adds to the strip's parallax on `x`.
          ...(horizontal ? { xPercent: 40 } : { y: 40 }),
          duration: 1.1,
          ease: EASE.reveal,
          delay,
          scrollTrigger,
        });
        break;
      case "fade":
        gsap.from(el, {
          autoAlpha: 0,
          duration: 1,
          ease: EASE.revealSoft,
          delay,
          scrollTrigger,
        });
        break;
      default:
        // A block of words rises line by line (kicker, title, body), anything else as one.
        if (el.dataset.kind === "text" && el.firstElementChild)
          gsap.from(el.firstElementChild.children, {
            autoAlpha: 0,
            y: horizontal ? 56 : 40,
            duration: 1.1,
            ease: EASE.reveal,
            delay,
            stagger: 0.14,
            scrollTrigger,
          });
        // yPercent on the strip, so it adds to the parallax's `y` there.
        else
          gsap.from(el, {
            autoAlpha: 0,
            ...(horizontal ? { yPercent: 22 } : { y: 40 }),
            duration: 1.1,
            ease: EASE.reveal,
            delay,
            scrollTrigger,
          });
    }
  });
}

/**
 * Desktop strip: the entrance of everything on the five step panels, scrubbed along the strip (it follows the
 * scroll, both ways), in the silk section's vocabulary (HeroIntroSection): things glide in with a tilt that
 * levels out, open through a feathered edge from the side that comes on screen first, and come into focus.
 * - The silk running through the panels weaves itself in just ahead of the screen's right edge, and a gold
 *   glint runs along it as the panel crosses.
 * - Photo and video frames: tilted, they level out while opening; the picture settles from a close-up and
 *   comes into focus; then a glint sweeps across it.
 * - Words: the kicker's letters close up, the title rises word by word out of its own line while it comes into
 *   focus, then the body; short lines and quotes come into focus; the closing script opens from the left.
 * - Step numbers rise digit by digit out of a blur; spices roll in.
 * The strip's parallax owns the items' `x` / `y` and the pictures' `xPercent`: nothing here touches them.
 */
function stripEntrances(
  root: HTMLElement,
  place: Place,
  blur: (px: number) => string,
) {
  // From when the element's left edge is `from` % across the screen to when it is `to` %.
  const along = (el: Element, from: number, to: number) =>
    place(el, ["left", from / 100], ["left", to / 100]);
  const q = gsap.utils.selector(root);
  const panels = q(".kitchen-panel:not(.kitchen-intro)");
  const lastPanel = panels[panels.length - 1];

  // Silk through the panels. The strip stops with the last panel's right edge on the screen's.
  for (const panel of panels) {
    const silk = panel.querySelector(".kitchen-silk");
    const enter = silk?.querySelector("[data-silk-enter]");
    if (!silk || !enter) continue;
    const flip = silk.hasAttribute("data-flip") ? -1 : 1;
    const last = panel === lastPanel;
    gsap
      .timeline({
        scrollTrigger: place(
          panel,
          ["left", 0.92],
          last ? ["right", 1] : ["right", 0.3],
        ),
      })
      .fromTo(
        enter,
        { "--silk-reveal": 0 },
        { "--silk-reveal": 135, ease: "none", duration: 1 },
        0,
      )
      .fromTo(
        enter,
        { yPercent: 16 * flip, rotate: -4 * flip, transformOrigin: "0% 50%" },
        { yPercent: 0, rotate: 0, ease: "expo.out", duration: 0.6 },
        0,
      );
    const glint = silk.querySelector("[data-glint]");
    if (glint)
      gsap.fromTo(
        glint,
        { xPercent: -130 },
        {
          xPercent: 330,
          ease: "power1.inOut",
          scrollTrigger: place(
            panel,
            ["left", 0.45],
            last ? ["right", 1] : ["right", 0.55],
          ),
        },
      );
  }

  for (const el of q(".kitchen-panel:not(.kitchen-intro) .kitchen-item")) {
    const words = el.querySelectorAll("[data-word]");
    switch (el.getAttribute("data-kind")) {
      case "text":
        gsap
          .timeline({
            defaults: { ease: "power3.out" },
            scrollTrigger: along(el, 100, 40),
          })
          .fromTo(
            el.querySelector(".kitchen-kicker"),
            { autoAlpha: 0, letterSpacing: "0.8em" },
            { autoAlpha: 1, letterSpacing: "0.2em", duration: 0.5 },
            0,
          )
          .fromTo(
            el.querySelector(".kitchen-title"),
            { filter: blur(14) },
            { filter: blur(0), ease: "power1.out", duration: 0.6 },
            0.05,
          )
          .fromTo(
            words,
            { yPercent: 120, rotate: 8, transformOrigin: "0% 100%" },
            { yPercent: 0, rotate: 0, duration: 0.45, stagger: 0.07 },
            0.05,
          )
          .fromTo(
            el.querySelector(".kitchen-body"),
            { autoAlpha: 0, yPercent: 16, filter: blur(10) },
            { autoAlpha: 1, yPercent: 0, filter: blur(0), duration: 0.5 },
            0.3,
          );
        break;
      case "media": {
        const side = el.getAttribute("data-reveal") === "slide";
        const picture = el.querySelector(":scope > div > :first-child");
        gsap
          .timeline({ scrollTrigger: along(el, 102, side ? 52 : 42) })
          .fromTo(
            el,
            { "--reveal": 0 },
            { "--reveal": 135, ease: "power1.out", duration: 1 },
            0,
          )
          .fromTo(
            el,
            {
              xPercent: side ? 30 : 0,
              yPercent: side ? 16 : 6,
              rotate: side ? 7 : 3.5,
              transformOrigin: "0% 100%",
            },
            {
              xPercent: 0,
              yPercent: 0,
              rotate: 0,
              ease: "expo.out",
              duration: 1,
            },
            0,
          )
          .fromTo(
            picture,
            { scale: 1.5, filter: blur(12) },
            { scale: 1.16, filter: blur(0), ease: "power2.out", duration: 1 },
            0,
          );
        const sheen = el.querySelector("[data-sheen]");
        if (sheen)
          gsap.fromTo(
            sheen,
            { xPercent: -120 },
            {
              xPercent: 250,
              ease: "power1.inOut",
              scrollTrigger: along(el, 62, 8),
            },
          );
        break;
      }
      case "caption":
        gsap.fromTo(
          el,
          { autoAlpha: 0, xPercent: 12, filter: blur(6) },
          {
            autoAlpha: 1,
            xPercent: 0,
            filter: blur(0),
            ease: "power2.out",
            scrollTrigger: along(el, 100, 55),
          },
        );
        break;
      case "line":
        gsap
          .timeline({
            defaults: { ease: "power3.out" },
            scrollTrigger: along(el, 100, 50),
          })
          .fromTo(
            el.firstElementChild,
            { filter: blur(10) },
            { filter: blur(0), ease: "power1.out", duration: 0.8 },
            0,
          )
          .fromTo(
            words,
            { yPercent: 120, rotate: 6, transformOrigin: "0% 100%" },
            { yPercent: 0, rotate: 0, duration: 0.5, stagger: 0.04 },
            0,
          );
        break;
      case "spices":
        el.querySelectorAll(".kitchen-spice").forEach((spice) => {
          // A roll: moving left while turning anticlockwise.
          gsap
            .timeline({
              defaults: { ease: "power3.out" },
              scrollTrigger: along(spice, 104, 58),
            })
            .fromTo(
              spice.querySelector(".kitchen-spice-frame > div"),
              { xPercent: 140, rotate: -260, scale: 0.35, autoAlpha: 0 },
              { xPercent: 0, rotate: 0, scale: 1, autoAlpha: 1, duration: 1 },
              0,
            )
            .fromTo(
              spice.querySelector(".kitchen-spice-label"),
              { autoAlpha: 0, letterSpacing: "0.6em" },
              { autoAlpha: 1, letterSpacing: "0.16em", duration: 0.6 },
              0.4,
            );
        });
        break;
      case "quote":
        gsap
          .timeline({
            defaults: { ease: "power3.out" },
            scrollTrigger: along(el, 100, 48),
          })
          .fromTo(
            el.querySelector("img"),
            { scale: 0.3, rotate: -40, autoAlpha: 0 },
            { scale: 1, rotate: 0, autoAlpha: 1, duration: 0.6 },
            0,
          )
          .fromTo(
            el.querySelector("blockquote"),
            { autoAlpha: 0, yPercent: 14, filter: blur(10) },
            { autoAlpha: 1, yPercent: 0, filter: blur(0), duration: 0.7 },
            0.15,
          )
          .fromTo(
            el.querySelector("figcaption"),
            { autoAlpha: 0, letterSpacing: "0.5em" },
            { autoAlpha: 1, letterSpacing: "0.16em", duration: 0.5 },
            0.45,
          );
        break;
      case "closing":
        gsap
          .timeline({
            defaults: { ease: "power2.out" },
            scrollTrigger: along(el, 100, 45),
          })
          .fromTo(
            el.querySelector(".kitchen-closing"),
            { "--reveal": 0, xPercent: -6, filter: blur(8) },
            { "--reveal": 135, xPercent: 0, filter: blur(0), duration: 1 },
            0,
          )
          .fromTo(
            el.querySelector(".kitchen-next"),
            { autoAlpha: 0, letterSpacing: "0.6em" },
            { autoAlpha: 1, letterSpacing: "0.2em", duration: 0.5 },
            0.5,
          );
        break;
    }
  }

  // Step numbers: the digits rise out of a blur, turning in from either side. The last panel's number rests at
  // about 75% of the screen when the strip ends, so its digits finish arriving before that, not at 35%.
  for (const numeral of q("[data-kitchen-numeral]"))
    gsap.fromTo(
      numeral.querySelectorAll("[data-digit]"),
      {
        yPercent: 55,
        rotate: (i: number) => (i ? 12 : -12),
        autoAlpha: 0,
        filter: blur(24),
      },
      {
        yPercent: 0,
        rotate: 0,
        autoAlpha: 1,
        filter: blur(0),
        ease: "power3.out",
        stagger: 0.15,
        scrollTrigger: along(numeral, 100, numeral.parentElement === lastPanel ? 85 : 35),
      },
    );
}

/**
 * A landed ribbon's resting motion (HeroIntroSection's silk): it sways, bobs, tilts and breathes (scaleY), each
 * on its own period, the periods never dividing into each other, so it never visibly repeats. Transform only.
 * `dir` mirrors it (two ribbons move against each other), `amp` scales it, `period` slows it.
 */
function silkSway(
  target: gsap.TweenTarget,
  { dir, amp, period }: { dir: 1 | -1; amp: number; period: number },
) {
  const loop = { ease: EASE.ambient, yoyo: true, repeat: -1 } as const;
  return [
    gsap.to(target, {
      x: () => dir * amp * window.innerWidth * 0.022,
      duration: 7 * period,
      ...loop,
    }),
    gsap.to(target, {
      y: () => -dir * amp * window.innerHeight * 0.018,
      duration: 4.6 * period,
      ...loop,
    }),
    gsap.to(target, {
      rotate: dir * amp * 1.4,
      duration: 9.4 * period,
      ...loop,
    }),
    gsap.to(target, {
      scaleY: 1 + amp * 0.05,
      transformOrigin: "50% 50%",
      duration: 5.8 * period,
      ...loop,
    }),
  ];
}

/** Steam over the broth pot: hidden, drawn in when it scrolls in, then drifting while on screen. */
function playSteam(svg: SVGSVGElement, trigger: TriggerVars) {
  hideSteam(svg);
  const ambient = createAmbientGroup(svg, "kitchen-steam");
  ambient.add(...steamDrift(svg));
  const draw = drawSteamIn(svg, { duration: 2.4 }).pause();
  ScrollTrigger.create({
    ...trigger,
    once: true,
    onEnter: () => {
      draw.play();
      ambient.start();
    },
  });
  return ambient;
}

/* ------------------------------------------------------------------------------ panels */

function IntroPanel() {
  const { t } = useTranslation("kitchen");
  return (
    <div
      data-kitchen-panel="intro"
      data-header-theme="stage"
      className="kitchen-panel kitchen-intro bg-teal-night"
      style={vars({ pw: INTRO_W })}
    >
      {/* Silk (desktop: two ribbons flying in, see the strip code; elsewhere the front one, still). Nested
          wrappers so the entrance and the sway never share a transform. */}
      <svg className="absolute size-0" aria-hidden="true" focusable="false">
        <filter
          id={RIPPLE_ID}
          x="-3%"
          y="-15%"
          width="106%"
          height="130%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.0035 0.022"
            numOctaves={1}
            seed={7}
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale={0}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </svg>
      <div
        data-ribbon="back"
        aria-hidden="true"
        className="kitchen-ribbon kitchen-ribbon-back"
      >
        <div data-silk-enter="">
          <div data-silk-drift="">
            <img
              src={ribbonWave}
              alt=""
              width={758}
              height={286}
              decoding="async"
            />
          </div>
        </div>
      </div>
      <div data-ribbon="front" aria-hidden="true" className="kitchen-ribbon">
        <div data-silk-enter="">
          <div data-silk-drift="" className="relative">
            <img
              src={ribbonWave}
              alt=""
              width={758}
              height={286}
              decoding="async"
            />
            <span className="kitchen-glint" style={GLINT_MASK}>
              <span data-glint="" />
            </span>
          </div>
        </div>
      </div>
      {/* Desktop only (kitchen.css): dish photos fill the right half; decorative, the words carry the panel. */}
      <div className="kitchen-intro-collage" aria-hidden="true">
        {INTRO_PHOTOS.map((f) => {
          const photo = f.photo;
          return (
            <div
              key={f.id}
              data-intro-frame={f.id}
              data-narrow={"narrow" in f ? "hide" : undefined}
              className="kitchen-intro-frame"
              style={vars({ r: f.r, t: f.t, w: f.w, h: f.h })}
            >
              <img
                data-intro-photo=""
                src={photo.src}
                srcSet={photo.srcSet}
                sizes={`${Math.round((f.w / 900) * 100 * 1.3)}vh`}
                alt=""
                width={photo.width}
                height={photo.height}
                decoding="async"
              />
            </div>
          );
        })}
      </div>
      <div data-reveal="rise" className="kitchen-intro-copy">
        <p className="kitchen-intro-script text-gold">{t("intro.script")}</p>
        <p className="kitchen-kicker text-gold-pale">{t("intro.kicker")}</p>
        <h2 id="kitchen-title" className="kitchen-intro-title text-steam">
          <Words text={t("intro.titleLine1")} />
          <br />
          <Words text={t("intro.titleLine2")} />
        </h2>
        <p className="kitchen-intro-lead text-gold-pale">
          <LangRuns text={t("intro.lead")} />
        </p>
        <p className="kitchen-cue kitchen-kicker text-gold">
          <span>{t("intro.cue")}</span>
          <svg
            data-cue="right"
            width="40"
            height="14"
            viewBox="0 0 40 14"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M0 7h38M32 1l6 6-6 6" />
          </svg>
          <svg
            data-cue="down"
            width="14"
            height="24"
            viewBox="0 0 14 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M7 0v22M1 16l6 6 6-6" />
          </svg>
        </p>
      </div>
    </div>
  );
}

function StagePanelView({
  panel,
  n,
  tk,
}: {
  panel: StagePanel;
  n: number;
  tk: LooseT;
}) {
  const tone = TONE[panel.tone];
  const dark = DARK_TONES.has(panel.tone);
  const number = String(n).padStart(2, "0");

  return (
    <div
      data-kitchen-panel={panel.id}
      data-header-theme={dark ? "stage" : "light"}
      aria-labelledby={`kitchen-${panel.id}`}
      role="group"
      className={cn("kitchen-panel", tone.bg)}
      style={vars({ pw: panel.w })}
    >
      {/* Silk through the strip (desktop): every other panel's is mirrored, so the ribbons join end to end. */}
      <div
        aria-hidden="true"
        className="kitchen-silk"
        data-flip={n % 2 ? "" : undefined}
        data-dark={dark ? "" : undefined}
      >
        <div data-silk-enter="">
          <div data-silk-drift="">
            <div className="kitchen-silk-art">
              <img
                src={ribbonWave}
                alt=""
                width={758}
                height={286}
                decoding="async"
              />
              <span className="kitchen-glint" style={GLINT_MASK}>
                <span data-glint="" />
              </span>
            </div>
          </div>
        </div>
      </div>
      <span
        data-kitchen-numeral=""
        aria-hidden="true"
        className={cn("kitchen-numeral", tone.numeral)}
        style={vars({ nx: panel.numeral.x, ny: panel.numeral.y })}
      >
        {[...number].map((digit, i) => (
          <span key={i} data-digit="">
            {digit}
          </span>
        ))}
      </span>
      <div className="kitchen-grid">
        {panel.items.map((item) => (
          <div
            key={item.id}
            data-kind={item.kind}
            data-reveal={item.kind === "spices" ? undefined : item.reveal}
            data-delay={item.delay}
            className={cn(
              "kitchen-item",
              item.kind === "media" && "kitchen-frame",
            )}
            style={vars({
              x: item.d.x,
              y: item.d.y,
              w: item.d.w,
              h: item.d.h,
              span: item.m?.span,
              rows: item.m?.rows,
              aspect: item.m?.aspect,
            })}
          >
            {renderItem(item, { panel, number, tone, dark, tk })}
            {item.kind === "media" ? (
              <span aria-hidden="true" className="kitchen-sheen">
                <span data-sheen="" />
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * A line of words, each in its own box (desktop: clipped below its line, so it can rise out of it). Rendered by
 * React rather than split at run time, so a language switch simply re-renders it. Spaces stay plain text; a
 * Thai line, without spaces, is one or a few boxes.
 */
function Words({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\s+)/).map((part, i) =>
        !part || /^\s+$/.test(part) ? (
          part
        ) : (
          <span key={i} className="kitchen-word">
            <span data-word="">{part}</span>
          </span>
        ),
      )}
    </>
  );
}

interface ItemContext {
  panel: StagePanel;
  number: string;
  tone: (typeof TONE)[PanelTone];
  dark: boolean;
  tk: LooseT;
}

function renderItem(
  item: StageItem,
  { panel, number, tone, dark, tk }: ItemContext,
): ReactNode {
  const key = (k: string) => `stages.${panel.id}.${k}`;
  switch (item.kind) {
    case "text":
      return (
        <div className="kitchen-text">
          <p className={cn("kitchen-kicker", tone.kicker)}>
            {tk("stageKicker", { n: number })}
          </p>
          <h3
            id={`kitchen-${panel.id}`}
            className={cn("kitchen-title", tone.title)}
          >
            <Words text={tk(key("title"))} />
          </h3>
          <p className={cn("kitchen-body", tone.body)}>
            <LangRuns text={tk(key("body"))} />
          </p>
        </div>
      );
    case "media":
      return (
        <KitchenMedia
          media={item.media}
          dark={dark}
          alt={item.alt ? stripLangTags(tk(key(item.alt))) : ""}
          caption={
            item.caption ? <LangRuns text={tk(key(item.caption))} /> : undefined
          }
          overlay={
            item.media.steam ? (
              <svg
                data-kitchen-steam=""
                aria-hidden="true"
                viewBox="0 0 420 520"
                className="pointer-events-none absolute top-[14%] left-[10%] h-[56%] w-[80%] opacity-80"
              >
                <SteamRibbons set={BOWL_STEAM} tone="stage" />
              </svg>
            ) : undefined
          }
        />
      );
    case "caption":
      return (
        <p className={cn("kitchen-caption", tone.body)}>{tk(key("caption"))}</p>
      );
    case "line":
      return (
        <p className={cn("kitchen-line", tone.title)}>
          <Words text={tk(key("line"))} />
        </p>
      );
    case "spices":
      return (
        <ul className="kitchen-spices" role="list">
          {item.spices.map((spice, i) => (
            <li
              key={spice}
              data-reveal={item.reveal}
              data-delay={0.15 * i}
              className="kitchen-spice"
            >
              <div className="kitchen-spice-frame">
                <KitchenMedia
                  media={{
                    type: "photo",
                    note: tk(key(`spices.${spice}`)),
                    photo: SPICE_PHOTOS[spice],
                  }}
                  dark={dark}
                  round
                />
              </div>
              <span className={cn("kitchen-spice-label", tone.body)}>
                {tk(key(`spices.${spice}`))}
              </span>
            </li>
          ))}
        </ul>
      );
    case "quote":
      return (
        <figure className="kitchen-quote">
          <img
            src={chefPhoto}
            alt=""
            width={745}
            height={745}
            loading="lazy"
            decoding="async"
          />
          <div>
            <blockquote className={tone.title}>{tk(key("quote"))}</blockquote>
            <figcaption className="text-gold-deep">
              {tk(key("quoteBy"))}
            </figcaption>
          </div>
        </figure>
      );
    case "closing":
      return (
        <div>
          <p className="kitchen-closing text-gold-deep">{tk(key("closing"))}</p>
          <p className={cn("kitchen-next", tone.body)}>
            {tk(key("next"))} <span aria-hidden="true">↓</span>
          </p>
        </div>
      );
  }
}

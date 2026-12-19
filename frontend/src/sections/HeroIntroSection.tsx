import { useRef, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";

import logoGold from "@/assets/identity/logo-gold.webp";
import ribbonWave from "@/assets/identity/ribbon-wave.png";
import { createAmbientGroup } from "@/features/steam";
import { useAppReady } from "@/lib/appReady";
import { EASE, gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { isLowEndDevice, MOTION_QUERIES } from "@/lib/motion";
import { scrollToTarget } from "@/lib/scroll";

/** Ribbon entrance: a fast sweep in from the edge that glides to rest, like silk settling. */
const SILK_EASE = "expo.out";

type SilkInOptions = {
  /** The edge the ribbon flies in from. */
  from: "left" | "right";
  /** Start offset, % of the ribbon's width (x) and height (y, signed). */
  x: number;
  y: number;
  /** Start tilt in degrees (sign follows the side). */
  rotate: number;
  duration: number;
  /** Cloth ripple (SVG filter). Only on the front ribbon, and never on low-end devices. */
  ripple: boolean;
};

/** Ripple filter id (front ribbon only: the back one is faint, a ripple there costs much and shows little). */
const RIPPLE_ID = "hero-silk-ripple";
type Ribbon = "wave-back" | "wave-front";

/** Soft reveal along the ribbon's length: opaque up to `--silk-reveal`%, then a long feathered fade. */
const revealMask = (from: "left" | "right") =>
  `linear-gradient(to ${from === "left" ? "left" : "right"}, #000 calc(var(--silk-reveal) * 1% - 35%), transparent calc(var(--silk-reveal) * 1%))`;

/**
 * One silk ribbon flying in:
 * - it glides in from its edge with a slight tilt that levels out (transform + opacity: compositor only),
 * - it fades in along its length through a feathered mask (the end that enters first shows first),
 * - on the front ribbon, an SVG displacement filter makes the cloth ripple while it flies and the ripples
 *   die out as it lands.
 *
 * Performance: the ripple is the only costly part (the filter re-rasterises the whole ribbon whenever it
 * changes), so it runs for the first 70% of the flight only, its parameters are written at ~30 fps (every
 * other frame; the glide itself stays at full rate), it uses one noise octave and a tight filter region,
 * and the filter is removed as soon as it is flat. No CSS blur on top of it.
 */
function silkIn(
  root: HTMLElement,
  ribbon: Ribbon,
  { from, x, y, rotate, duration, ripple }: SilkInOptions,
) {
  const target = root.querySelector<HTMLElement>(
    `[data-hero-enter="${ribbon}"]`,
  );
  const s = from === "left" ? -1 : 1;
  const mask = revealMask(from);

  const tl = gsap.timeline();
  if (!target) return tl;
  tl.set(
    target,
    { "--silk-reveal": 0, maskImage: mask, WebkitMaskImage: mask },
    0,
  )
    .fromTo(
      target,
      {
        xPercent: s * x,
        yPercent: y,
        rotate: s * -rotate,
        transformOrigin: from === "left" ? "100% 50%" : "0% 50%",
      },
      { xPercent: 0, yPercent: 0, rotate: 0, duration, ease: SILK_EASE },
      0,
    )
    .to(
      target,
      { "--silk-reveal": 135, duration: duration * 0.75, ease: "power1.out" },
      0,
    )
    .fromTo(
      target,
      { opacity: 0 },
      { opacity: 1, duration: 0.6, ease: "sine.out" },
      0,
    )
    .set(
      target,
      { maskImage: "none", WebkitMaskImage: "none" },
      duration * 0.75,
    );

  const img = root.querySelector<HTMLElement>(`[data-hero-silk="${ribbon}"]`);
  const filter = root.querySelector<SVGFilterElement>(`#${RIPPLE_ID}`);
  const turbulence = filter?.querySelector("feTurbulence");
  const displacement = filter?.querySelector("feDisplacementMap");
  if (!ripple || !img || !turbulence || !displacement) return tl;

  const rippleFor = duration * 0.7;
  // The noise stretches as it flattens, so the folds look like they travel and smooth out
  const state = { scale: 80, fx: 0.0035, fy: 0.022 };
  const write = (force = false) => {
    if (!force && gsap.ticker.frame % 2) return;
    displacement.setAttribute("scale", state.scale.toFixed(1));
    turbulence.setAttribute(
      "baseFrequency",
      `${state.fx.toFixed(5)} ${state.fy.toFixed(5)}`,
    );
  };
  tl.set(img, { filter: `url(#${RIPPLE_ID})` }, 0)
    .fromTo(
      state,
      { scale: 80, fx: 0.0035, fy: 0.022 },
      {
        scale: 0,
        fx: 0.0012,
        fy: 0.006,
        duration: rippleFor,
        ease: "power2.out",
        onStart: () => write(true),
        onUpdate: () => write(),
      },
      0,
    )
    .set(img, { filter: "none" }, rippleFor);
  return tl;
}

/**
 * Resting motion for a ribbon once it has landed: it sways side to side, bobs, tilts and "breathes"
 * (a slight scaleY swell, like cloth catching a draught). Each property loops on its own period, and the
 * periods do not divide into each other, so the combined motion never visibly repeats.
 * Transform only (compositor), so it costs nothing per frame. Amplitudes follow the viewport.
 * `dir` mirrors the motion so the two ribbons move against each other; `period` slows a ribbon down.
 */
function silkSway(
  target: gsap.TweenTarget,
  { dir, amp, period }: { dir: 1 | -1; amp: number; period: number },
) {
  const loop = { ease: EASE.ambient, yoyo: true, repeat: -1 } as const;
  return [
    gsap.to(target, {
      x: () => dir * amp * window.innerWidth * 0.028,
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
      scaleY: 1 + amp * 0.045,
      transformOrigin: "50% 50%",
      duration: 5.8 * period,
      ...loop,
    }),
  ];
}

/**
 * Hero intro (the original hero, content-flow §1, architecture §4.2 / §7.5 / §8), which opens the page again
 * (client feedback 2026-12-17), before the video hero and its event intro: a full-viewport teal stage with the
 * tracked event line, centred gold logo, lead line, ribbon waves across the lower part, and a scroll cue. It holds
 * the page's h1. Its entrance plays after the loading screen.
 *
 * Way out: held still while the video hero slides up over it (HeroSection); meanwhile the logo lifts and fades,
 * the waves part with parallax and the stage dims under the incoming video.
 *
 * Layering (back → front): stage gradient (`.stage`) → back ribbon wave → front ribbon wave → copy.
 * Every animated piece has up to three nested wrappers so tweens never fight over the same transform:
 * `data-hero-lift` (scroll handover) → `data-hero-enter` (entrance) → `data-hero-drift` (ambient).
 */
export function HeroIntroSection() {
  const { t } = useTranslation();
  const ready = useAppReady();
  const rootRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;
      const q = gsap.utils.selector(root);
      const mm = gsap.matchMedia();

      // Reduced motion: no branch at all. Everything is visible, drawn and still (CSS defaults).
      mm.add(MOTION_QUERIES.motion, () => {
        const enter = (name: string) => q(`[data-hero-enter="${name}"]`);
        const lift = (name: string) => q(`[data-hero-lift="${name}"]`);
        const vh = () => window.innerHeight;

        // ── Scroll handover: as the video hero comes up over it, the logo lifts and fades, the waves slide apart
        //    with parallax and the stage dims. Wrappers only, so it never fights the entrance.
        gsap
          .timeline({
            defaults: { ease: "none" },
            scrollTrigger: {
              id: "hero-intro-handover",
              trigger: root,
              start: "top top",
              end: "bottom top",
              scrub: 0.8,
              invalidateOnRefresh: true,
            },
          })
          .to(lift("cue"), { opacity: 0, duration: 0.15 }, 0)
          .to(
            lift("kicker"),
            { y: () => -0.08 * vh(), opacity: 0, duration: 0.45 },
            0,
          )
          .to(
            lift("logo"),
            { y: () => -0.2 * vh(), scale: 0.94, duration: 1 },
            0,
          )
          .to(
            lift("logo"),
            { opacity: 0, duration: 0.55, ease: "power1.in" },
            0.1,
          )
          .to(
            lift("lead"),
            { y: () => -0.12 * vh(), opacity: 0, duration: 0.5 },
            0,
          )
          .to(
            lift("event"),
            { y: () => -0.1 * vh(), opacity: 0, duration: 0.45 },
            0,
          )
          .to(lift("hosts"), { opacity: 0, duration: 0.25 }, 0)
          .to(
            lift("wave-back"),
            { xPercent: -12, yPercent: -14, duration: 1 },
            0,
          )
          .to(lift("wave-front"), { xPercent: 9, yPercent: 8, duration: 1 }, 0)
          .to(
            lift("shade"),
            { opacity: 0.6, duration: 1, ease: "power1.in" },
            0,
          );

        // ── Hold: the section stays on screen while the video hero comes up over it (with its video full-bleed, so
        //    it reads as the film rising over the title). No spacing: the page keeps its length.
        ScrollTrigger.create({
          id: "hero-intro-hold",
          trigger: root,
          start: "top top",
          end: () => `+=${root.offsetHeight}`,
          pin: true,
          pinSpacing: false,
        });

        // ── Ambient loops: only after the entrance, paused off-screen and while the tab is hidden.
        const ambient = createAmbientGroup(root, "hero-ambient");
        const cleanup = () => ambient.kill();

        if (!ready) {
          // The loading screen is still on top: hold everything in its pre-entrance state.
          gsap.set(
            [
              ...enter("kicker"),
              ...enter("logo"),
              ...enter("lead"),
              ...enter("event"),
              ...enter("hosts"),
              ...enter("cue"),
            ],
            {
              opacity: 0,
            },
          );
          gsap.set([...enter("wave-back"), ...enter("wave-front")], {
            opacity: 0,
          });
          return cleanup;
        }

        // ── Entrance (straight after the loader): kicker → logo from a soft blur → silk ribbons fly in from
        //    both sides → lead → cue.
        const softBlur = !isLowEndDevice();
        const intro = gsap.timeline({ defaults: { ease: EASE.revealSoft } });
        intro
          .fromTo(
            enter("kicker"),
            { opacity: 0, y: 12 },
            { opacity: 1, y: 0, duration: 1.4 },
            0,
          )
          .fromTo(
            enter("logo"),
            { opacity: 0, y: 28, filter: softBlur ? "blur(10px)" : "none" },
            {
              opacity: 1,
              y: 0,
              filter: softBlur ? "blur(0px)" : "none",
              duration: 2,
              ease: EASE.reveal,
              clearProps: "filter",
            },
            0.25,
          )
          // Silk ribbons fly in from opposite edges: back from the left, front from the right.
          .add(
            silkIn(root, "wave-back", {
              from: "left",
              x: 60,
              y: 16,
              rotate: 5,
              duration: 3.4,
              ripple: false,
            }),
            0.2,
          )
          .add(
            silkIn(root, "wave-front", {
              from: "right",
              x: 55,
              y: -12,
              rotate: 4,
              duration: 3.6,
              ripple: softBlur,
            }),
            0.35,
          )
          .fromTo(
            enter("lead"),
            { opacity: 0, y: 14 },
            { opacity: 1, y: 0, duration: 1.6 },
            1,
          )
          .fromTo(
            enter("event"),
            { opacity: 0, y: 12 },
            { opacity: 1, y: 0, duration: 1.6 },
            1.3,
          )
          .fromTo(
            enter("hosts"),
            { opacity: 0, y: 8 },
            { opacity: 1, y: 0, duration: 1.4 },
            1.7,
          )
          .fromTo(
            enter("cue"),
            { opacity: 0, y: 8 },
            { opacity: 1, y: 0, duration: 1.4 },
            2,
          );
        intro.add(() => ambient.start(), 2);

        ambient.add(
          // A pale-gold glint sweeps along the front ribbon once it has landed, then every few seconds.
          gsap.fromTo(
            q("[data-hero-shine]"),
            { opacity: 1, xPercent: -100 },
            {
              xPercent: 250,
              duration: 2.4,
              ease: "sine.inOut",
              delay: 1.2,
              repeat: -1,
              repeatDelay: 7,
            },
          ),
          ...silkSway(q('[data-hero-drift="wave-front"]'), {
            dir: 1,
            amp: 1,
            period: 1,
          }),
          ...silkSway(q('[data-hero-drift="wave-back"]'), {
            dir: -1,
            amp: 1.2,
            period: 1.15,
          }),
          gsap.to(q("[data-hero-cue-dot]"), {
            keyframes: { y: [-4, 30], opacity: [0, 1, 1, 0], easeEach: "none" },
            ease: EASE.ambient,
            duration: 2.6,
            repeat: -1,
            repeatDelay: 0.9,
          }),
        );

        return cleanup;
      });
    },
    { scope: rootRef, dependencies: [ready], revertOnUpdate: true },
  );

  // The cue leads to the video hero, the next thing on the page.
  const onCue = (event: MouseEvent<HTMLAnchorElement>) => {
    const hero = document.getElementById("hero");
    if (!hero) return;
    event.preventDefault();
    scrollToTarget(hero);
  };

  return (
    <section
      ref={rootRef}
      id="hero-intro"
      data-header-theme="stage"
      aria-labelledby="hero-intro-title"
      className="stage relative isolate h-svh min-h-[34rem] overflow-hidden"
    >
      {/* Ribbon waves (identity artwork), lower part of the stage */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {/* Cloth ripple for the entrance: noise displaces the ribbon; the entrance drives its strength to 0
            and then drops the filter. Long horizontal / short vertical noise = folds across the ribbon. */}
        <svg className="absolute size-0" focusable="false">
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
              seed={3}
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
          data-hero-lift="wave-back"
          className="absolute bottom-[34svh] -left-[40vw] w-[150vw] sm:bottom-[30svh] sm:-left-[24vw] sm:w-[100vw] lg:bottom-[26svh] lg:-left-[10vw] lg:w-[66vw]"
        >
          <div data-hero-enter="wave-back">
            <div data-hero-drift="wave-back" className="will-change-transform">
              <img
                data-hero-silk="wave-back"
                src={ribbonWave}
                alt=""
                width={758}
                height={286}
                decoding="async"
                className="h-auto w-full -scale-x-100 opacity-30"
              />
            </div>
          </div>
        </div>
        <div
          data-hero-lift="wave-front"
          className="absolute -bottom-[6svh] -left-[62vw] w-[220vw] sm:-left-[30vw] sm:w-[150vw] lg:-bottom-[15svh] lg:-left-[6vw] lg:w-[112vw]"
        >
          <div data-hero-enter="wave-front">
            <div
              data-hero-drift="wave-front"
              className="relative will-change-transform"
            >
              <img
                data-hero-silk="wave-front"
                src={ribbonWave}
                alt=""
                width={758}
                height={286}
                decoding="async"
                className="h-auto w-full opacity-95"
              />
              {/* Glint: a gold band inside a container masked (statically) to the ribbon's shape. The band
                  moves by transform only, so the sweep stays on the compositor (no repaint, no blend mode). */}
              <div
                className="absolute inset-0 overflow-hidden"
                style={{
                  maskImage: `url(${ribbonWave})`,
                  maskSize: "100% 100%",
                  WebkitMaskImage: `url(${ribbonWave})`,
                  WebkitMaskSize: "100% 100%",
                }}
              >
                <div
                  data-hero-shine=""
                  className="absolute inset-y-0 left-0 w-[40%] opacity-0 will-change-transform"
                  style={{
                    backgroundImage:
                      "linear-gradient(105deg, transparent 30%, color-mix(in oklab, var(--color-gold-pale) 40%, transparent) 50%, transparent 70%)",
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Dims as the video hero comes up over the section (scroll handover) */}
      <div
        data-hero-lift="shade"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1] bg-teal-night opacity-0"
      />

      {/* Copy */}
      <div className="relative mx-auto flex h-full max-w-5xl flex-col items-center px-6 pt-[clamp(5.5rem,15svh,9.5rem)] pb-[clamp(1rem,3.5svh,2.25rem)] text-center">
        <div data-hero-lift="kicker">
          <p
            data-hero-enter="kicker"
            className="font-caps text-[clamp(0.8rem,1vw,1rem)] leading-[1.3] font-medium tracking-[0.3em] text-gold-pale uppercase"
          >
            {t("hero.kicker")}
          </p>
        </div>

        <div data-hero-lift="logo" className="mt-[clamp(1rem,4.5svh,3.5rem)]">
          <h1 id="hero-intro-title" lang="vi" className="sr-only">
            {t("hero.title")}
          </h1>
          <img
            data-hero-enter="logo"
            src={logoGold}
            alt={t("brand.logoAlt")}
            width={566}
            height={379}
            fetchPriority="high"
            decoding="async"
            className="h-auto w-[min(clamp(11.5rem,26vw,20rem),38svh)] select-none"
            draggable={false}
          />
        </div>

        <div data-hero-lift="lead" className="mt-[clamp(0.75rem,3svh,2.25rem)]">
          <p
            data-hero-enter="lead"
            className="max-w-[34ch] text-[clamp(1rem,1.25vw,1.2rem)] leading-relaxed text-pretty text-steam/90"
          >
            {t("hero.lead")}
          </p>
        </div>

        {/* The occasion: event name, then why it is held */}
        <div data-hero-lift="event" className="mt-[clamp(0.75rem,2.5svh,2rem)]">
          <div
            data-hero-enter="event"
            className="flex flex-col items-center [text-shadow:0_1px_12px_var(--color-teal-night)]"
          >
            <span
              aria-hidden="true"
              className="mb-[clamp(0.5rem,1.75svh,1.25rem)] block h-px w-10 bg-gold-pale/50"
            />
            <p className="font-caps text-[clamp(0.78rem,0.95vw,0.95rem)] leading-[1.4] font-semibold tracking-[0.22em] text-gold-pale uppercase">
              {t("hero.eventName")}
            </p>
            <p className="mt-2 max-w-[46ch] text-[clamp(0.85rem,1vw,0.98rem)] leading-relaxed text-pretty text-steam/80">
              {t("hero.eventOccasion")}
            </p>
          </div>
        </div>

        {/* Organisers, above the scroll cue */}
        <div
          data-hero-lift="hosts"
          className="mt-auto pt-[clamp(0.75rem,2.5svh,2rem)]"
        >
          <div
            data-hero-enter="hosts"
            className="flex flex-col items-center gap-0.5 [text-shadow:0_1px_10px_var(--color-teal-night),0_0_2px_var(--color-teal-night)]"
          >
            <p className="font-caps text-[0.66rem] leading-[1.3] font-medium tracking-[0.28em] text-gold-pale/80 uppercase">
              {t("hero.hostsLabel")}
            </p>
            <p className="max-w-[75ch] text-[clamp(0.78rem,0.9vw,0.88rem)] leading-snug text-balance text-steam">
              {t("hero.host1")}
            </p>
            <p className="max-w-[75ch] text-[clamp(0.78rem,0.9vw,0.88rem)] leading-snug text-balance text-steam">
              {t("hero.host2")}
            </p>
            <p className="mt-[clamp(0.4rem,1.2svh,0.9rem)] font-caps text-[0.66rem] leading-[1.3] font-medium tracking-[0.28em] text-gold-pale/80 uppercase">
              {t("hero.partnersLabel")}
            </p>
            {/* Participating units: one under another on phones; from sm up one line, a dot between them. */}
            <ul className="flex max-w-[90ch] flex-col items-center sm:flex-row sm:flex-wrap sm:justify-center gap-x-2.5 gap-y-0.5 text-[clamp(0.78rem,0.9vw,0.88rem)] leading-snug text-steam">
              {(["partner1", "partner2", "partner3"] as const).map((key, i) => (
                <li key={key} className="flex items-center gap-x-2.5">
                  {i > 0 ? (
                    <span aria-hidden="true" className="hidden text-gold-pale/70 sm:inline">
                      ·
                    </span>
                  ) : null}
                  <span className="text-balance">{t(`hero.${key}`)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div data-hero-lift="cue" className="mt-[clamp(0.5rem,1.5svh,1rem)]">
          <a
            data-hero-enter="cue"
            href="#hero"
            onClick={onCue}
            className="inline-flex flex-col items-center gap-3 rounded-full px-4 py-2 text-steam/85 [text-shadow:0_1px_12px_var(--color-teal-night)] no-underline transition-colors duration-500 hover:text-steam focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-pale"
          >
            <span className="font-caps text-[0.72rem] leading-[1.3] font-medium tracking-[0.28em] uppercase">
              {t("hero.scrollCue")}
            </span>
            <span
              aria-hidden="true"
              className="relative block h-10 w-2 overflow-hidden"
            >
              <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-steam/25" />
              <span
                data-hero-cue-dot=""
                className="absolute top-0 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-gold-pale"
              />
            </span>
          </a>
        </div>
      </div>
    </section>
  );
}

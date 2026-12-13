import "@/features/coming-soon/comingSoon.css";

import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import logoDarkRim from "@/assets/identity/logo-dark-rim.webp";
import ribbonWave from "@/assets/identity/ribbon-wave.png";
import {
  Countdown,
  EVENT,
  NotifyForm,
  useCountdown,
} from "@/features/coming-soon";
import { LanguageSwitch } from "@/features/language-gate/LanguageSwitch";
import { createAmbientGroup } from "@/features/steam";
import { useAppReady } from "@/lib/appReady";
import { EASE, gsap, useGSAP } from "@/lib/gsap";
import { isLowEndDevice, MOTION_QUERIES } from "@/lib/motion";
import { stripLangTags } from "@/lib/text";

/**
 * `/:lang/coming-soon` (architecture §4.1). The layout reference (centred logo, big title, lead, countdown,
 * email pill) set in the identity of the landscape poster (§8.1): teal stage, gold logo, tracked caps line
 * and ribbon waves across the bottom.
 *
 * Phases follow the event clock: before (countdown), live (22–23/12) and after (thanks).
 * In pre-launch mode (`VITE_SITE_MODE=coming-soon`) this is the only page.
 *
 * Temporarily off (2026-12-13): the "explore the journey" link and the share / copy link / add-to-calendar
 * row. `ShareActions` and the `comingSoon.explore` / `comingSoon.share.*` strings are kept, so restoring is
 * one block each: `<ShareActions calendar={phase !== "after"} />` in a `shrink-0` block after the centred
 * column, and a `<Link to={`/${lang}`}>` with `t("comingSoon.explore")` under the form when `!COMING_SOON_MODE`.
 */
export default function ComingSoonPage() {
  const { t } = useTranslation();
  const ready = useAppReady();
  const rootRef = useRef<HTMLElement>(null);
  const countdown = useCountdown(EVENT.start, EVENT.end);
  const { phase } = countdown;

  // Tab title for this page; the site title comes back when leaving it.
  const pageTitle = t(`comingSoon.${phase}.title`);
  useEffect(() => {
    document.title = `${pageTitle} · ${stripLangTags(t("brand.logoAlt"))}`;
    return () => {
      document.title = stripLangTags(t("meta.title"));
    };
  }, [pageTitle, t]);

  // One-screen page: no vertical or horizontal scroll (nor rubber-banding) while it is open.
  useEffect(() => {
    const html = document.documentElement;
    html.classList.add("cs-locked");
    return () => html.classList.remove("cs-locked");
  }, []);

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;
      const q = gsap.utils.selector(root);
      const mm = gsap.matchMedia();

      // Reduced motion: no branch. Everything is visible, drawn and still (the markup's default state).
      mm.add(MOTION_QUERIES.motion, () => {
        const enter = q("[data-cs-enter]");
        const ambient = createAmbientGroup(root, "coming-soon-ambient");
        const cleanup = () => ambient.kill();

        if (!ready) {
          // The loading screen is still on top: hold the pre-entrance state.
          gsap.set(enter, { opacity: 0 });
          gsap.set(q("[data-cs-wave-enter]"), { opacity: 0 });
          return cleanup;
        }

        const softBlur = !isLowEndDevice();
        const intro = gsap.timeline({ defaults: { ease: EASE.revealSoft } });
        intro
          .fromTo(
            q('[data-cs-enter="logo"]'),
            { opacity: 0, y: 24, filter: softBlur ? "blur(10px)" : "none" },
            {
              opacity: 1,
              y: 0,
              filter: softBlur ? "blur(0px)" : "none",
              duration: 1.8,
              ease: EASE.reveal,
              clearProps: "filter",
            },
            0.2,
          )
          .fromTo(
            q('[data-cs-enter="copy"]'),
            { opacity: 0, y: 14 },
            { opacity: 1, y: 0, duration: 1.4, stagger: 0.16 },
            0,
          )
          .fromTo(
            q('[data-cs-wave-enter="back"]'),
            { xPercent: -14, opacity: 0 },
            { xPercent: 0, opacity: 1, duration: 2.6 },
            0.3,
          )
          .fromTo(
            q('[data-cs-wave-enter="front"]'),
            { xPercent: 12, opacity: 0 },
            { xPercent: 0, opacity: 1, duration: 2.8 },
            0.45,
          );
        intro.add(() => ambient.start(), 2.4);

        ambient.add(
          gsap.to(q('[data-cs-wave-drift="front"]'), {
            x: 18,
            y: -6,
            duration: 13,
            ease: EASE.ambient,
            yoyo: true,
            repeat: -1,
          }),
          gsap.to(q('[data-cs-wave-drift="back"]'), {
            x: -14,
            y: 5,
            duration: 15,
            ease: EASE.ambient,
            yoyo: true,
            repeat: -1,
          }),
        );
        return cleanup;
      });
    },
    { scope: rootRef, dependencies: [ready], revertOnUpdate: true },
  );

  return (
    <main
      ref={rootRef}
      id="main"
      data-header-theme="stage"
      aria-labelledby="coming-soon-title"
      // Exactly one screen: pinned to the viewport, never scrolls (the page is sized by svh instead).
      className="stage cs-stage fixed inset-0 isolate overflow-hidden"
    >
      {/* Ribbon waves (identity artwork) along the bottom, as on the poster */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
      >
        <div className="absolute bottom-[10svh] -left-[40vw] w-[150vw] sm:-left-[20vw] sm:w-[100vw] lg:bottom-[6svh] lg:-left-[8vw] lg:w-[66vw]">
          <div data-cs-wave-enter="back">
            <div data-cs-wave-drift="back" className="will-change-transform">
              <img
                src={ribbonWave}
                alt=""
                width={758}
                height={286}
                decoding="async"
                className="h-auto w-full -scale-x-100 opacity-15"
              />
            </div>
          </div>
        </div>
        <div className="absolute -bottom-[12svh] -left-[62vw] w-[220vw] sm:-left-[30vw] sm:w-[150vw] lg:-bottom-[24svh] lg:-left-[6vw] lg:w-[112vw]">
          <div data-cs-wave-enter="front">
            <div data-cs-wave-drift="front" className="will-change-transform">
              <img
                src={ribbonWave}
                alt=""
                width={758}
                height={286}
                decoding="async"
                className="h-auto w-full opacity-70"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="absolute top-[clamp(0.6rem,2.2svh,1.5rem)] right-[clamp(0.6rem,3vw,2rem)] z-10">
        <LanguageSwitch tone="stage" />
      </div>

      {/*
        One column, one screen tall. Every size and gap scales with the viewport height (svh), so the page fits
        from a 360 × 640 phone to a large desktop. Below 600 px / 560 px of height the lead and the privacy note
        become screen-reader-only and landscape phones (< 440 px) lose most of the top padding, so every screen fits.
        Phones keep room at the top for the language switch; from `sm` the switch sits beside the centred column.
      */}
      <div className="mx-auto flex h-full max-w-3xl flex-col items-center px-5 pt-[clamp(3.5rem,8svh,5.5rem)] pb-[clamp(0.75rem,2.5svh,2rem)] text-center sm:px-8 sm:pt-[clamp(1rem,7svh,5.5rem)] [@media(max-height:440px)]:pt-2.5">
        <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center">
          <p
            data-cs-enter="copy"
            className="font-caps text-[clamp(0.72rem,1vw,0.95rem)] leading-[1.3] font-medium tracking-[0.3em] text-gold-pale uppercase"
          >
            {t("hero.kicker")}
          </p>

          {/* A soft cream glow behind the logo, and a variant of the dark-ground logo whose PHỞ and bowl carry a
              baked hairline cream rim ("Việt Nam" and the tagline untouched), lift the teal PHỞ off the stage
              glow. The wrapper carries the entrance, so glow and logo blur in together. */}
          <span
            data-cs-enter="logo"
            className="cs-logo mt-[clamp(0.5rem,2svh,1.75rem)]"
          >
            <img
              src={logoDarkRim}
              alt={stripLangTags(t("brand.logoAlt"))}
              width={572}
              height={385}
              fetchPriority="high"
              decoding="async"
              draggable={false}
              className="h-auto w-[clamp(4.25rem,min(34vw,20svh),14rem)] select-none [@media(max-height:440px)]:w-[16svh]"
            />
          </span>

          <h1
            id="coming-soon-title"
            data-cs-enter="copy"
            className="font-display mt-[clamp(0.4rem,2.2svh,1.75rem)] text-[clamp(1.5rem,min(9vw,6.5svh),4rem)] leading-[1.3] font-bold tracking-[0.06em] text-balance text-steam uppercase"
          >
            {pageTitle}
          </h1>

          <p
            data-cs-enter="copy"
            className="mt-[clamp(0.25rem,1svh,0.75rem)] max-w-[46ch] text-[clamp(0.875rem,min(3.8vw,2.2svh),1.1rem)] leading-relaxed text-balance text-steam/90 [@media(max-height:600px)]:sr-only"
          >
            {t(`comingSoon.${phase}.lead`)}
          </p>

          {phase === "before" ? (
            <div
              data-cs-enter="copy"
              className="mt-[clamp(0.6rem,3.5svh,2.5rem)] w-full"
            >
              <Countdown value={countdown} />
            </div>
          ) : null}

          <div
            data-cs-enter="copy"
            className="mt-[clamp(0.75rem,4svh,2.75rem)] w-full"
          >
            <NotifyForm />
          </div>
        </div>
      </div>
    </main>
  );
}

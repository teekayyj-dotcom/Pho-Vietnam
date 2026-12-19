import { Volume2, VolumeX } from "lucide-react";
import { useRef, useState, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";

import { BunnyBackgroundVideo } from "@/components/media/BunnyBackgroundVideo";
import { VIDEOS } from "@/content/videos";
import { useAppReady } from "@/lib/appReady";
import { gsap, ScrollTrigger, SplitText, useGSAP } from "@/lib/gsap";
import { MOTION_QUERIES, prefersReducedMotion } from "@/lib/motion";
import { getLenis, scrollToTarget } from "@/lib/scroll";
import { delimitThaiWords, hasThai, ZWSP } from "@/lib/text";

/** Snap: how far a scroll must go (share of the hero) before it commits to the next section, and back. */
const SNAP_COMMIT = 0.06;
const SNAP_DURATION = 1.1;
const snapEase = (t: number) => 1 - Math.pow(1 - t, 3);
/** Easing of the video's move from full-bleed into the intro's frame (applied to scroll progress). */
const morphEase = gsap.parseEase("sine.inOut");
/**
 * Way in, while this section slides up over the held hero intro: the video starts this much closer (1 = no zoom)
 * and settles to full-bleed as the section reaches the top of the screen.
 */
const ENTER_ZOOM = 1.18;
const enterEase = gsap.parseEase("sine.out");

/**
 * Hero video → event intro, one scroll story (after kingriver.com.au's "video story", run the other way), right
 * after the hero intro (logo and silk) that opens the page:
 *
 * 0. Way in: this section slides up over the hero intro, which is held still and dims while its logo lifts away
 *    (HeroIntroSection); the video comes up full-bleed with it, a little close, and settles as it reaches the top.
 * 1. Hero: the Bunny Stream video fills the screen, nothing else on it. Its heading is for screen readers
 *    and search engines only. The teal `.stage` gradient shows while the video loads (and if it cannot).
 * 2. As the page scrolls, the same video shrinks into the square frame on the right of the event intro
 *    (kicker, heading, paragraph, link on the left) and then scrolls on with it. On phones the frame sits
 *    above the copy.
 *
 * How: one media layer spans both sections, with a `sticky` viewport-sized box. Each scroll update places the
 * media between "whole viewport" and the frame's resting place (where it sits once the intro reaches the top)
 * by the eased progress (the intro's top travelling from the bottom of the screen to the top), so the video
 * only ever shrinks and moves one way; after that it scrolls on with the frame. The media box gets a non-uniform scale, its inner
 * box the inverse, so the picture keeps its proportions and always covers: transforms only, no layout.
 * Reduced motion: the same placement with the progress rounded, so the video jumps to the frame halfway.
 *
 * Way out, to the map: the section is held still at its end (pinned without spacing, by transform so the video's
 * sticky box keeps working) for the screen the map section takes to come up over it. That section is transparent
 * until its steam has filled the screen (useScrollTour "Approach"), so the steam forms over this still picture
 * (the event intro and its framed video) and the line between the two is never seen. Reduced motion: no hold;
 * the map simply follows.
 *
 * Snap: the page eases to a whole section (on down to the intro, on up back to the video). With a wheel,
 * trackpad or keys it takes over as soon as the scroll passes SNAP_COMMIT, so the motion never stops
 * half-way; with touch it starts when the scroll comes to rest. Done through Lenis; no Lenis (reduced
 * motion): no snap.
 */
export function HeroSection() {
  const { t, i18n } = useTranslation();
  /** The visitor wants sound (on by default); `audible` is whether it is actually heard right now. */
  const [soundOn, setSoundOn] = useState(true);
  const [audible, setAudible] = useState(false);
  const heroVideoRef = useRef<HTMLVideoElement | null>(null);

  const toggleSound = () => {
    if (audible) {
      setSoundOn(false);
      return;
    }
    setSoundOn(true);
    // Unmute inside the click itself: Safari only allows audible playback from within the gesture.
    const video = heroVideoRef.current;
    if (!video) return;
    video.muted = false;
    video
      .play()
      .then(() => setAudible(true))
      .catch(() => {
        video.muted = true;
      });
  };
  const ready = useAppReady();
  const rootRef = useRef<HTMLDivElement>(null);
  /** The video's part of the page is on screen: it plays only then (client feedback 2026-12-19). */
  const [inView, setInView] = useState(false);

  // ── Play on screen only, the sound following the scroll (client feedback 2026-12-19: "start when scrolled to,
  //    stop once past, but let the sound fade as you scroll down so it never cuts off"). From the moment the hero
  //    starts to come up (its top at 60% of the screen) until the whole story has left (its bottom at the top of
  //    the screen, after the hold under the map's steam), the video plays. The volume rises over the way in, is
  //    full while the video fills the screen, then falls (eased) over the shrink into the frame and the way out,
  //    so it is silent by the time playback stops; the same in reverse coming back up. Browsers that ignore
  //    `volume` (iOS Safari) simply play and stop with the scroll.
  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;
      const fade = gsap.parseEase("sine.inOut");
      const setVolume = (v: number) => {
        const video = heroVideoRef.current;
        if (video) video.volume = gsap.utils.clamp(0, 1, v);
      };
      // Measured after the hero intro's pin (created once the app is ready, above this on the page): refreshed
      // first, these would miss its spacing and start a screen early (`refreshPriority: -1`).
      // Way in: silent → full as the hero comes up to the top.
      ScrollTrigger.create({
        id: "hero-sound-in",
        trigger: root,
        refreshPriority: -1,
        start: "top 60%",
        end: "top top",
        onUpdate: (self) => setVolume(fade(self.progress)),
        onLeaveBack: () => setVolume(0),
      });
      // Way out: full → silent over the shrink and the hold.
      ScrollTrigger.create({
        id: "hero-sound-out",
        trigger: root,
        refreshPriority: -1,
        start: "top top",
        end: "bottom top",
        onUpdate: (self) => setVolume(1 - fade(self.progress)),
        onLeave: () => setVolume(0),
      });
      // Playback: the whole range.
      ScrollTrigger.create({
        id: "hero-play",
        trigger: root,
        refreshPriority: -1,
        start: "top 60%",
        end: "bottom top",
        // From the scroll position itself: on a refresh `isActive` still holds the state from before it.
        onToggle: (self) => setInView(self.isActive),
        onRefresh: (self) => {
          const y = self.scroll();
          setInView(y >= self.start && y <= self.end);
        },
      });
    },
    { scope: rootRef },
  );

  // ── Video placement (always on: it is layout, not decoration)
  useGSAP(
    () => {
      const root = rootRef.current;
      const box = root?.querySelector<HTMLElement>("[data-story-box]");
      const media = root?.querySelector<HTMLElement>("[data-story-media]");
      const inner = root?.querySelector<HTMLElement>("[data-story-inner]");
      const scrim = root?.querySelector<HTMLElement>("[data-story-scrim]");
      const frame = root?.querySelector<HTMLElement>("[data-story-frame]");
      const hero = root?.querySelector<HTMLElement>("#hero");
      const intro = root?.querySelector<HTMLElement>("#event-intro");
      const caption = root?.querySelector<HTMLElement>("[data-story-caption]");
      const shade = root?.querySelector<HTMLElement>("[data-story-shade]");
      if (
        !root ||
        !box ||
        !media ||
        !inner ||
        !scrim ||
        !frame ||
        !hero ||
        !intro
      )
        return;

      const layout = () => {
        const W = box.clientWidth;
        const H = box.clientHeight;
        if (!W || !H) return;
        const reduced = prefersReducedMotion();

        // Way in: 0 while the section's top is at the bottom of the screen, 1 once it reaches the top.
        const vh = window.innerHeight;
        const enter = reduced
          ? 1
          : enterEase(
              gsap.utils.clamp(0, 1, 1 - root.getBoundingClientRect().top / vh),
            );
        const zoom = ENTER_ZOOM + (1 - ENTER_ZOOM) * enter;

        const b = box.getBoundingClientRect();
        const f = frame.getBoundingClientRect();
        const introTop = intro.getBoundingClientRect().top;
        let p = gsap.utils.clamp(
          0,
          1,
          1 - introTop / Math.max(1, hero.offsetHeight),
        );
        if (reduced) p = Math.round(p);
        const a = morphEase(p);
        const lerp = (from: number, to: number) => from + (to - from) * a;

        // Aim at where the frame will rest once the intro reaches the top of the screen, not where it is now:
        // during the morph the frame is still sliding up from below, and chasing it pulls the video down and
        // back up again. Past that point the two are the same and the video rides along with the frame.
        const targetTop = f.top - b.top - Math.max(0, introTop);
        const sx = Math.max(1, lerp(W, f.width)) / W;
        const sy = Math.max(1, lerp(H, f.height)) / H;
        const cover = Math.max(sx, sy);
        media.style.transform = `translate3d(${lerp(0, f.left - b.left)}px, ${lerp(0, targetTop)}px, 0) scale(${sx}, ${sy})`;
        inner.style.transform = `scale(${(cover / sx) * zoom}, ${(cover / sy) * zoom})`;
        scrim.style.opacity = String(1 - a);
        // The event line belongs to the full-bleed video only: gone within the first fifth of the shrink, so it
        // never hangs over the frame or the intro's text mid-way.
        if (caption) {
          const c = gsap.utils.clamp(0, 1, 1 - p / 0.2);
          caption.style.opacity = c.toFixed(3);
          caption.style.visibility = c <= 0.001 ? "hidden" : "";
        }
        if (shade) shade.style.opacity = gsap.utils.clamp(0, 1, 1 - p / 0.2).toFixed(3);
      };

      ScrollTrigger.create({
        id: "hero-story",
        trigger: root,
        start: "top bottom",
        end: "bottom top",
        onUpdate: layout,
        onRefresh: layout,
      });
      layout();
    },
    { scope: rootRef },
  );

  // ── Way out: held still at the end while the map section comes up over it (see the doc comment)
  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES.motion, () => {
        ScrollTrigger.create({
          id: "hero-hold",
          trigger: root,
          start: "bottom bottom",
          end: () => `+=${window.innerHeight}`,
          pin: true,
          pinSpacing: false,
          pinType: "transform",
        });
      });
    },
    { scope: rootRef },
  );

  // ── Snap to a whole section
  useGSAP(
    () => {
      const hero = rootRef.current?.querySelector<HTMLElement>("#hero");
      if (!hero) return;
      const mm = gsap.matchMedia();

      mm.add(MOTION_QUERIES.motion, () => {
        let direction = 1;
        let snapping = false;
        let release = 0;
        // Wheel / trackpad / keys: commit while the scroll is still moving. Touch: wait for it to come to rest
        // (a native touch scroll, finger or momentum, would fight a programmatic one).
        let touchInput = false;
        const onTouch = () => {
          touchInput = true;
        };
        const onWheel = () => {
          touchInput = false;
        };

        const snapTo = (target: number) => {
          const lenis = getLenis();
          if (!lenis || snapping) return;
          snapping = true;
          const done = () => {
            snapping = false;
            window.clearTimeout(release);
          };
          // `lock`: leftover wheel / trackpad inertia cannot pull against the snap while it runs.
          lenis.scrollTo(target, {
            duration: SNAP_DURATION,
            easing: snapEase,
            lock: true,
            onComplete: done,
          });
          // onComplete is skipped if the scroll is cut short: never stay stuck in "snapping".
          release = window.setTimeout(done, SNAP_DURATION * 1000 + 300);
        };

        const range = ScrollTrigger.create({
          id: "hero-snap",
          trigger: hero,
          start: "top top",
          end: "bottom top",
          onUpdate: (self) => {
            direction = self.direction;
            if (touchInput || snapping) return;
            const p = self.progress;
            if (p <= 0 || p >= 1) return;
            // Past the threshold the snap takes over at once, carrying the scroll on without a stop: the video
            // never freezes half-shrunk while the page waits for the scroll to settle.
            if (direction > 0 && p > SNAP_COMMIT) snapTo(self.end);
            else if (direction < 0 && p < 1 - SNAP_COMMIT) snapTo(self.start);
          },
        });

        // Touch (and any scroll that came to rest part-way): ease to the nearer whole section.
        const onScrollEnd = () => {
          if (snapping) return;
          const { start, end } = range;
          const y = window.scrollY;
          if (y <= start + 2 || y >= end - 2) return; // already on a whole section (or past the hero)
          const progress = (y - start) / (end - start);
          snapTo(
            direction > 0
              ? progress > SNAP_COMMIT
                ? end
                : start
              : progress < 1 - SNAP_COMMIT
                ? start
                : end,
          );
        };
        ScrollTrigger.addEventListener("scrollEnd", onScrollEnd);
        window.addEventListener("touchstart", onTouch, { passive: true });
        window.addEventListener("wheel", onWheel, { passive: true });

        return () => {
          ScrollTrigger.removeEventListener("scrollEnd", onScrollEnd);
          window.removeEventListener("touchstart", onTouch);
          window.removeEventListener("wheel", onWheel);
          window.clearTimeout(release);
        };
      });
    },
    { scope: rootRef },
  );

  // ── Intro copy entrance: the heading rises line by line from behind a mask while the video settles into
  //    its frame, then the kicker, paragraph and link. Reduced motion: everything is simply there.
  useGSAP(
    () => {
      const intro = rootRef.current?.querySelector<HTMLElement>("#event-intro");
      const title = intro?.querySelector<HTMLElement>("[data-intro-title]");
      if (!intro || !title) return;
      const q = gsap.utils.selector(intro);
      const mm = gsap.matchMedia();

      mm.add(MOTION_QUERIES.motion, () => {
        const rest = [...q("[data-intro-kicker]"), ...q("[data-intro-reveal]")];
        if (!ready) {
          gsap.set([title, ...rest], { autoAlpha: 0 });
          return;
        }

        const thai = hasThai(title.textContent ?? "");
        const split = SplitText.create(title, {
          type: "lines",
          mask: "lines",
          linesClass: "split-line",
          aria: "auto",
          ...(thai
            ? {
                prepareText: (raw: string) => delimitThaiWords(raw),
                wordDelimiter: { delimiter: ZWSP, replaceWith: "" },
              }
            : {}),
        });

        gsap
          .timeline({
            defaults: { ease: "power3.out" },
            scrollTrigger: {
              id: "event-intro-enter",
              trigger: intro,
              start: "top 45%",
              once: true,
            },
          })
          .fromTo(
            q("[data-intro-kicker]"),
            { autoAlpha: 0, y: 12 },
            { autoAlpha: 1, y: 0, duration: 0.9 },
            0,
          )
          .set(title, { autoAlpha: 1 }, 0)
          .fromTo(
            split.lines,
            { yPercent: 110 },
            { yPercent: 0, duration: 1.2, stagger: 0.1 },
            0.1,
          )
          .fromTo(
            q("[data-intro-reveal]"),
            { autoAlpha: 0, y: 28 },
            { autoAlpha: 1, y: 0, duration: 1, stagger: 0.15 },
            0.45,
          );

        return () => split.revert();
      });
    },
    {
      scope: rootRef,
      dependencies: [ready, i18n.resolvedLanguage],
      revertOnUpdate: true,
    },
  );

  const onCta = (event: MouseEvent<HTMLAnchorElement>) => {
    const journey = document.getElementById("journey");
    if (!journey) return;
    event.preventDefault();
    scrollToTarget(journey, { focus: journey });
  };

  return (
    <div
      ref={rootRef}
      className="relative isolate bg-teal-night shadow-[0_-28px_60px_-12px_rgb(6_38_45/0.55)]"
    >
      {/* The video, over both sections: full-bleed on the hero, then in the intro's frame. Never takes clicks. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10"
      >
        <div
          data-story-box=""
          className="sticky top-0 h-lvh w-full overflow-hidden"
        >
          <div
            data-story-media=""
            className="absolute inset-0 origin-top-left overflow-hidden will-change-transform"
          >
            <div
              data-story-inner=""
              className="stage absolute inset-0 will-change-transform"
            >
              <BunnyBackgroundVideo
                videoId={VIDEOS.hero}
                play={ready && inView}
                sound={soundOn}
                onAudibleChange={setAudible}
                mediaRef={heroVideoRef}
                className="absolute inset-0"
              />
            </div>
            {/* Soft top scrim so the site header stays legible over bright frames; fades out as the video shrinks */}
            <div
              data-story-scrim=""
              className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-teal-night/45 to-transparent"
            />
            {/* Shade under the event line: part of the video layer, so it stays on the video's bottom edge while the
                page scrolls (in the hero section it rode up with the text and left a hard edge across the video).
                Eased stops, no banding; fades with the line (layout). */}
            <div
              data-story-shade=""
              className="absolute inset-x-0 bottom-0 h-[min(22rem,48%)]"
              style={{
                backgroundImage:
                  "linear-gradient(to top, rgb(16 76 89 / 0.78) 0%, rgb(16 76 89 / 0.7) 14%, rgb(16 76 89 / 0.56) 30%, rgb(16 76 89 / 0.38) 47%, rgb(16 76 89 / 0.2) 64%, rgb(16 76 89 / 0.08) 81%, rgb(16 76 89 / 0) 100%)",
              }}
            />
          </div>
        </div>
      </div>

      <section
        id="hero"
        data-header-theme="stage"
        aria-labelledby="hero-title"
        className="relative h-svh min-h-[34rem]"
      >
        <h2 id="hero-title" lang="vi" className="sr-only">
          {t("hero.title")}
        </h2>
        {/* The event line, over the bottom of the full-bleed video; fades out as the video starts to shrink */}
        <div
          data-story-caption=""
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 pt-24 pr-20 pb-[clamp(1.5rem,5svh,3rem)] pl-5 md:px-10"
        >
          <div className="mx-auto flex max-w-[90rem] flex-col items-start gap-2 [text-shadow:0_1px_12px_var(--color-teal-night)]">
            <p className="font-caps text-[clamp(0.8rem,1vw,1rem)] leading-[1.4] font-semibold tracking-[0.22em] text-gold-pale uppercase">
              {t("hero.eventName")}
            </p>
            <p className="max-w-[52ch] text-[clamp(0.9rem,1.05vw,1.05rem)] leading-relaxed text-pretty text-steam/90">
              {t("hero.eventOccasion")}
            </p>
          </div>
        </div>
        {/* Sound toggle. Muted (refused autoplay or turned off) shows the crossed speaker; a press turns it on. */}
        <button
          type="button"
          data-sound-control=""
          onClick={toggleSound}
          aria-pressed={audible}
          aria-label={audible ? t("hero.soundOff") : t("hero.soundOn")}
          title={audible ? t("hero.soundOff") : t("hero.soundOn")}
          className="absolute right-5 bottom-[clamp(1.5rem,5svh,3rem)] z-30 grid size-11 place-items-center rounded-full border border-gold-pale/40 bg-teal-night/55 text-steam backdrop-blur-sm transition-colors hover:bg-teal-night/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-pale md:right-10"
        >
          {audible ? <Volume2 className="size-5" strokeWidth={1.6} /> : <VolumeX className="size-5" strokeWidth={1.6} />}
        </button>
      </section>

      <section
        id="event-intro"
        data-header-theme="stage"
        aria-labelledby="event-intro-title"
        className="relative overflow-clip text-steam"
      >
        <div className="mx-auto grid max-w-[90rem] gap-10 px-5 pt-[clamp(6rem,14svh,8.5rem)] pb-[clamp(4rem,10svh,6rem)] md:px-10 min-h-svh lg:grid-cols-2 lg:gap-16">
          <div
            data-intro-copy=""
            className="flex flex-col justify-between gap-10 lg:gap-16"
          >
            <div className="flex flex-col gap-6">
              <p
                data-intro-kicker=""
                className="font-caps text-[0.72rem] leading-[1.3] font-medium tracking-[0.28em] text-gold-pale uppercase lg:text-[0.8rem]"
              >
                {t("eventIntro.kicker")}
              </p>
              <h2
                // Remount per language: reverting the previous SplitText would otherwise put the old text back
                key={i18n.resolvedLanguage}
                id="event-intro-title"
                data-intro-title=""
                className="font-display text-[clamp(1.5rem,2.45vw,2.5rem)] leading-[1.16] font-bold tracking-[0.01em] text-balance text-gold uppercase"
              >
                {t("eventIntro.title")}
              </h2>
            </div>

            <div className="flex flex-col items-start gap-8 lg:max-w-[30rem]">
              <p
                data-intro-reveal=""
                className="text-[clamp(1rem,1.15vw,1.125rem)] leading-relaxed text-pretty text-steam/85"
              >
                {t("eventIntro.body")}
              </p>
              <a
                data-intro-reveal=""
                href="#journey"
                onClick={onCta}
                className="group inline-flex items-center gap-4 border border-gold/60 px-7 py-4 font-caps text-[0.75rem] leading-none font-semibold tracking-[0.2em] text-gold uppercase no-underline transition-colors duration-500 hover:border-gold hover:bg-gold hover:text-teal-night focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-pale"
              >
                {t("eventIntro.cta")}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="size-3.5 fill-current transition-transform duration-500 group-hover:translate-x-1"
                >
                  <path d="M9 4l8 8-8 8V4Z" />
                </svg>
              </a>
            </div>
          </div>

          {/* Where the video comes to rest (it is drawn by the media layer above, not in here) */}
          <div
            data-story-frame=""
            className="order-first aspect-square w-full lg:order-none lg:w-[min(100%,calc(100svh-15rem))] lg:self-end lg:justify-self-end"
          />
        </div>
      </section>
    </div>
  );
}

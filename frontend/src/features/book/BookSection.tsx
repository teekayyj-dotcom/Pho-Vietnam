/**
 * The book section (content-flow §2 steps 2–4; book-flow-research option C): the printed book, opened and read
 * page by page (its pages are the PDF's own, pages.ts / BookSpreads.tsx). It ends the page.
 *
 * One scroll-scrubbed progress (0..1) over a tall section with a sticky full-viewport stage. Each frame is a
 * pure function of that progress and of the geometry measured from the DOM spread (bookTimeline.ts), applied
 * to the DOM book and, while it is shown, to the lazy three.js book, which therefore always match:
 *
 *   the closed book turns toward the viewer, the cover opens around the spine (three.js) on the title page,
 *   shown at once, crossfade to the DOM book; the book flattens and is framed for reading ("Open the book"
 *   lands there);
 *   and there the scroll ends. The reader turns the pages: the arrow buttons, a click on the page (left half:
 *   back, right half: on) or the arrow keys, one step at a time at a fixed pace (narrow screens: one page at a
 *   time, the view moving from the left page to the right one, then following the turning page).
 *
 * Works with or without Lenis (ScrollTrigger + native sticky). Reduced motion: stacked panels, no 3D.
 */
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";

import { gsap, ScrollTrigger, useGSAP } from "@/lib/gsap";
import { MOTION_QUERIES } from "@/lib/motion";
import { scrollToTarget } from "@/lib/scroll";
import { cn } from "@/lib/utils";

import type { BookSceneApi } from "./BookScene";
import { BookPanels, BookSpreads3D } from "./BookSpreads";
import {
  type BookFrame,
  type BookGeometry,
  computeFrame,
  hingeZ,
  type NavState,
  navStops,
  OPEN_PROGRESS,
  TOTAL_SVH,
  wrapTransform,
} from "./bookTimeline";
import { supportsWebGL, useMediaQuery, useNearViewport } from "./hooks";
import { LAST_PAGE, SPREADS } from "./pages";

const BookScene = lazy(() => import("./BookScene"));

/** One page at a time below this (kept in sync with `.pho-book-stage[data-narrow]`). */
export const BOOK_NARROW_QUERY = "(max-width: 767px), (max-aspect-ratio: 1/1)";
/** Height of the pinned book: the timeline's scroll length plus the sticky stage itself. */
const SCROLL_LENGTH = `${TOTAL_SVH + 100}svh`;

/** Seconds for one page turn, and for the view moving between the two pages of a spread (narrow). */
const TURN_S = 1.1;
const PAN_S = 0.7;

/** The page numbers in view at a reading stop: a spread (wide) or one page (narrow). */
function stopPages({ turn, left }: NavState, narrow: boolean): string {
  const [l, r] = SPREADS[Math.round(turn)];
  if (narrow) return String((left > 0.5 && l ? l : r).n);
  return l ? `${l.n}–${r.n}` : String(r.n);
}

const NAV_BUTTON =
  "inline-flex size-11 items-center justify-center rounded-full border border-teal/30 bg-cream/90 text-teal shadow-[0_6px_18px_-10px_rgb(11_53_64/0.5)] transition-colors duration-300 hover:border-teal hover:bg-teal hover:text-steam disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-teal-deep";

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-4 fill-none stroke-current stroke-2"
    >
      <path
        d={dir === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-full px-7 py-3 text-sm font-semibold transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-teal-deep";

export interface BookSectionProps {
  /** Section id (in-page links). */
  id?: string;
  className?: string;
}

export function BookSection(props: BookSectionProps) {
  const reduced = useMediaQuery(MOTION_QUERIES.reduce);
  return reduced ? <BookStatic {...props} /> : <BookScroll {...props} />;
}

/* ------------------------------------------------------------------------------------------ shared */

function OpenAction({
  onOpen,
  openRef,
}: {
  onOpen: () => void;
  openRef?: React.Ref<HTMLButtonElement>;
}) {
  const { t } = useTranslation("book");
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <button
        ref={openRef}
        type="button"
        onClick={onOpen}
        className={cn(BUTTON, "bg-teal text-steam hover:bg-teal-deep")}
      >
        {t("actions.open")}
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------ scroll mode */

interface Leaf {
  el: HTMLElement;
  front: HTMLElement | null;
  back: HTMLElement | null;
  /** Last written visibility (only leaves next to the open spread are drawn). */
  shown: boolean | null;
}

interface Parts {
  scene: HTMLElement;
  wrap: HTMLElement;
  cover: HTMLElement;
  leaves: Leaf[];
  under: HTMLElement;
  /** Front edge of the page block: shown while the book is tilted, gone once it is framed flat for reading. */
  blockEdge: HTMLElement;
  shadowLeft: HTMLElement;
  shades: Record<"coverFront" | "coverBack", HTMLElement>;
}

function collectParts(stage: HTMLElement): Parts | null {
  const q = (name: string) =>
    stage.querySelector<HTMLElement>(`[data-book="${name}"]`);
  const scene = q("scene");
  const wrap = q("wrap");
  const cover = q("cover");
  const under = q("under");
  const blockEdge = q("block-edge");
  const shadowLeft = q("shadow-left");
  const coverFront = q("shade-cover-front");
  const coverBack = q("shade-cover-back");
  if (
    !scene ||
    !wrap ||
    !cover ||
    !under ||
    !blockEdge ||
    !shadowLeft ||
    !coverFront ||
    !coverBack
  )
    return null;
  const leaves = Array.from(
    stage.querySelectorAll<HTMLElement>('[data-book="leaf"]'),
    (el) => ({
      el,
      front: el.querySelector<HTMLElement>('[data-shade="front"]'),
      back: el.querySelector<HTMLElement>('[data-shade="back"]'),
      shown: null,
    }),
  );
  return {
    scene,
    wrap,
    cover,
    leaves,
    under,
    blockEdge,
    shadowLeft,
    shades: { coverFront, coverBack },
  };
}

const px = (v: string) => Number.parseFloat(v) || 0;

/** Measure the DOM spread (untransformed layout sizes): the three.js book is sized from this. */
function measure(
  stage: HTMLElement,
  parts: Parts,
  narrow: boolean,
): BookGeometry | null {
  const board = stage.querySelector<HTMLElement>('[data-book="board"]');
  const boardEdge = stage.querySelector<HTMLElement>(
    '[data-book="board-edge"]',
  );
  const blockEdge = stage.querySelector<HTMLElement>(
    '[data-book="block-edge"]',
  );
  if (!board || !boardEdge || !blockEdge) return null;
  const wcs = getComputedStyle(parts.wrap);
  const pageW = px(wcs.width) / 2;
  const pageH = px(wcs.height);
  if (!pageW || !pageH) return null;
  const sceneW = parts.scene.clientWidth;
  const sceneH = parts.scene.clientHeight;
  return {
    pageW,
    pageH,
    thickness: px(getComputedStyle(blockEdge).height),
    board: px(getComputedStyle(boardEdge).height),
    overhang: px(getComputedStyle(board).width) - pageW,
    perspective: px(getComputedStyle(parts.scene).perspective) || pageH * 3.2,
    stageW: stage.clientWidth,
    stageH: stage.clientHeight,
    offsetX: px(wcs.left) + px(wcs.marginLeft) + pageW - sceneW / 2,
    offsetY: px(wcs.top) + px(wcs.marginTop) + pageH / 2 - sceneH / 2,
    narrow,
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Depth between stacked leaves once the book is framed for reading (px): enough to keep them in order. */
const FLAT_GAP = 0.1;
/** A sideways swipe at least this long (px) turns the page. */
const SWIPE_PX = 40;
/** Depth of the flat leaves' base, just above the open cover and the board (z 0) (px). */
const FLAT_BASE = 0.4;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Show or hide an element, writing only on change. */
const setShown = (
  leaf: { el: HTMLElement; shown: boolean | null },
  on: boolean,
) => {
  if (leaf.shown === on) return;
  leaf.shown = on;
  leaf.el.style.visibility = on ? "" : "hidden";
};

const show = (el: HTMLElement | null, opacity: number, collapse = false) => {
  if (!el) return;
  el.style.opacity = opacity.toFixed(3);
  const hidden = opacity <= 0.001;
  // A faded-out button also leaves the flow (collapse), so the one still shown stays centred.
  if (collapse) el.style.display = hidden ? "none" : "";
  else el.style.visibility = hidden ? "hidden" : "visible";
};

function BookScroll({ id = "book", className }: BookSectionProps) {
  const { t, i18n } = useTranslation("book");
  const lang = i18n.resolvedLanguage ?? "en";
  const narrow = useMediaQuery(BOOK_NARROW_QUERY);
  const headingId = `${id}-title`;

  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const glRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLParagraphElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const greetingRef = useRef<HTMLHeadingElement>(null);

  const partsRef = useRef<Parts | null>(null);
  const geoRef = useRef<BookGeometry | null>(null);
  const progressRef = useRef({ p: 0 });
  const triggerRef = useRef<ScrollTrigger | null>(null);
  const sceneApiRef = useRef<BookSceneApi | null>(null);
  const sceneReadyRef = useRef(false);
  /** Last value written (the under page's visibility). */
  const underRef = useRef<{ el: HTMLElement; shown: boolean | null } | null>(
    null,
  );

  // The reader's place once the book is open: one of `stops`, tweened from one to the next on each step.
  const stops = useMemo(() => navStops(narrow), [narrow]);
  const stopsRef = useRef(stops);
  const navRef = useRef<NavState>({ ...stops[0] });
  const navTweenRef = useRef<gsap.core.Tween | null>(null);
  const stopRef = useRef(0);
  const [stop, setStop] = useState(0);
  /** The book is framed for reading (the page controls are on). */
  const readingRef = useRef(false);
  const [reading, setReading] = useState(false);
  const goToRef = useRef<(i: number) => void>(() => {});

  const [webgl] = useState(
    () => typeof document !== "undefined" && supportsWebGL(),
  );
  const near = useNearViewport(rootRef, "120% 0px");

  /** Apply the current frame to the DOM book, the UI and the three.js book. */
  const draw = useCallback(() => {
    const parts = partsRef.current;
    const g = geoRef.current;
    if (!parts || !g) return;
    const f: BookFrame = computeFrame(progressRef.current.p, g, navRef.current);
    const T = g.thickness;

    // Page controls on once the book is framed; scrolling back up closes it to the title page.
    const isReading = progressRef.current.p >= OPEN_PROGRESS - 0.005;
    if (isReading !== readingRef.current) {
      readingRef.current = isReading;
      setReading(isReading);
      if (!isReading) goToRef.current(0);
    }

    parts.wrap.style.transform = wrapTransform(f);
    parts.cover.style.transform = `translateZ(${hingeZ(f.cover, T).toFixed(2)}px) rotateY(${(-180 * f.cover).toFixed(3)}deg)`;

    // The leaves: each turns in its own slice of `turn`. Unturned ones stack on the right (the first on top),
    // turned ones on the left (the last turned on top), a hair apart. Only the leaves next to the open spread
    // are drawn: the top of each stack and the one turning; the rest are hidden under them anyway.
    const turning = (p: number) => Math.sin(Math.PI * p) * 0.75;
    const n = parts.leaves.length;
    const gap = Math.min(0.4, T / (n + 4));
    const top = Math.floor(f.turn);
    parts.leaves.forEach((leaf, j) => {
      const on = j >= top - 1 && j <= top + 1;
      setShown(leaf, on);
      if (!on) return;
      const tj = clamp01(f.turn - j);
      // Pages lift a few degrees from the spine once the DOM spread is shown (flat again for reading).
      const angle = -180 * tj + f.lift * lerp(-2.2, 3, tj);
      // Unturned leaves stack on the right, a page block high; framed for reading (`flat`) they settle to the
      // left stack's height, so both pages of the spread show at the same size.
      // Flat, only the drawn leaves (top - 1 … top + 1) need an order, FLAT_GAP apart just above the open cover
      // (z 0): the right page then lies at the left page's depth and shows at its size, edge for edge (a full
      // stack's height would bring it closer to the viewer, a pixel or two larger in perspective).
      const zRight = lerp(T - j * gap, FLAT_BASE + (top + 2 - j) * FLAT_GAP, f.flat);
      const zLeft = lerp(1.5 + j * gap, FLAT_BASE + (j - top + 2) * FLAT_GAP, f.flat);
      const z = lerp(zRight, zLeft, tj);
      leaf.el.style.transform = `translateZ(${z.toFixed(2)}px) rotateY(${angle.toFixed(3)}deg)`;
      if (leaf.front)
        leaf.front.style.opacity = (tj < 0.5 ? turning(tj) : 0).toFixed(3);
      if (leaf.back)
        leaf.back.style.opacity = (tj >= 0.5 ? turning(tj) : 0).toFixed(3);
    });
    if (underRef.current) setShown(underRef.current, top >= n - 1);
    const underZ = lerp(T - n * gap - 0.5, FLAT_BASE, f.flat);
    parts.under.style.transform = `translateZ(${underZ.toFixed(2)}px) rotateY(${(-1.4 * f.lift).toFixed(3)}deg)`;
    // The block's edge stands a full page block high: once the stacks settle flat it would stick out under the
    // right page (a strip the left page lacks), so it goes as the book flattens.
    const edgeZ = lerp(T, FLAT_BASE, f.flat);
    parts.blockEdge.style.transform = `translateZ(${edgeZ.toFixed(2)}px) rotateX(-90deg) scaleY(${(1 - f.flat).toFixed(3)})`;
    parts.blockEdge.style.opacity = (1 - f.flat).toFixed(3);

    parts.shades.coverFront.style.opacity = (
      f.cover < 0.5 ? turning(f.cover) : 0
    ).toFixed(3);
    parts.shades.coverBack.style.opacity = (
      f.cover >= 0.5 ? turning(f.cover) : 0
    ).toFixed(3);
    // Squared so the left contact shadow builds late in the opening instead of a grey patch half-way.
    parts.shadowLeft.style.opacity = (f.cover * f.cover).toFixed(3);

    // Handoff: while the three.js book is up, the DOM book waits underneath (opacity 0, still in the
    // accessibility tree); during the crossfade it is fully there and only the canvas fades out.
    const gl = sceneReadyRef.current;
    parts.scene.style.opacity = gl && f.skin >= 0.999 ? "0" : "1";
    show(glRef.current, gl ? f.skin : 0);

    show(hintRef.current, f.hint);
    show(openRef.current, f.openUi, true);

    sceneApiRef.current?.update(f);
  }, []);

  // Measure the DOM spread, fit the text, size the three.js book from it. Again on resize, fonts, language.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let raf = 0;
    const run = () => {
      raf = 0;
      const parts = collectParts(stage);
      if (!parts) return;
      partsRef.current = parts;
      underRef.current = { el: parts.under, shown: null };
      const g = measure(stage, parts, narrow);
      if (!g) return;
      geoRef.current = g;
      sceneApiRef.current?.setGeometry(g);
      draw();
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(run);
    };
    run();
    const ro = new ResizeObserver(schedule);
    ro.observe(stage);
    const fonts = document.fonts;
    fonts?.addEventListener("loadingdone", schedule);
    void fonts?.ready.then(schedule);
    return () => {
      ro.disconnect();
      fonts?.removeEventListener("loadingdone", schedule);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [narrow, lang, draw]);

  // One scrubbed progress for the whole section (works with Lenis feeding ScrollTrigger, or native scroll).
  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;
      const tween = gsap.fromTo(
        progressRef.current,
        { p: 0 },
        {
          p: 1,
          ease: "none",
          onUpdate: draw,
          scrollTrigger: {
            id: `${id}-scroll`,
            trigger: root,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.6,
          },
        },
      );
      triggerRef.current = tween.scrollTrigger ?? null;
      draw();
      return () => {
        triggerRef.current = null;
      };
    },
    { scope: rootRef, dependencies: [id, draw] },
  );

  const onScene = useCallback(
    (api: BookSceneApi | null, ready: boolean) => {
      sceneApiRef.current = api;
      sceneReadyRef.current = api !== null && ready;
      if (api && geoRef.current) api.setGeometry(geoRef.current);
      draw();
    },
    [draw],
  );

  /** Move to reading stop `i`: one page turn (or, narrow, one pan between the pages of a spread). */
  const goTo = useCallback(
    (i: number) => {
      const list = stopsRef.current;
      const k = Math.max(0, Math.min(list.length - 1, i));
      if (k === stopRef.current) return;
      const to = list[k];
      const turning = Math.abs(to.turn - navRef.current.turn) > 0.001;
      stopRef.current = k;
      setStop(k);
      navTweenRef.current?.kill();
      navTweenRef.current = gsap.to(navRef.current, {
        turn: to.turn,
        left: to.left,
        duration: turning ? TURN_S : PAN_S,
        ease: "power1.inOut",
        onUpdate: draw,
      });
    },
    [draw],
  );
  goToRef.current = goTo;

  // A new layout (wide ↔ narrow) has other stops: back to the start of the book.
  useEffect(() => {
    stopsRef.current = stops;
    navTweenRef.current?.kill();
    navRef.current = { ...stops[0] };
    stopRef.current = 0;
    setStop(0);
    draw();
  }, [stops, draw]);

  useEffect(() => () => void navTweenRef.current?.kill(), []);

  // Arrow keys turn the pages while the book is open on screen.
  useEffect(() => {
    if (!reading) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey
      )
        return;
      const el = e.target as HTMLElement | null;
      if (
        el?.closest(
          'input, textarea, select, [contenteditable="true"], [role="dialog"]',
        )
      )
        return;
      if (e.key === "ArrowRight") goTo(stopRef.current + 1);
      else if (e.key === "ArrowLeft") goTo(stopRef.current - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [reading, goTo]);

  /** A click on the open book: the left half goes back, the right half on. */
  const onStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!readingRef.current) return;
    if ((e.target as Element).closest("button, a")) return;
    const box = e.currentTarget.getBoundingClientRect();
    goTo(stopRef.current + (e.clientX - box.left < box.width / 2 ? -1 : 1));
  };

  // Phones (client feedback 2026-12-18): a sideways swipe on the open book turns the page, like a real one; a
  // mostly vertical move stays a scroll.
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const p = e.touches[0];
    touchRef.current =
      readingRef.current && e.touches.length === 1
        ? { x: p.clientX, y: p.clientY }
        : null;
  };
  const onTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchRef.current;
    touchRef.current = null;
    const p = e.changedTouches[0];
    if (!start || !p || !readingRef.current) return;
    const dx = p.clientX - start.x;
    const dy = p.clientY - start.y;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    goTo(stopRef.current + (dx < 0 ? 1 : -1));
  };

  const openBook = () => {
    const st = triggerRef.current;
    if (!st) return;
    scrollToTarget(st.start + (st.end - st.start) * OPEN_PROGRESS, {
      focus: greetingRef.current,
    });
  };

  return (
    <section
      ref={rootRef}
      id={id}
      data-header-theme="light"
      aria-labelledby={headingId}
      tabIndex={-1}
      className={cn(
        "pointer-events-none relative z-[2] text-ink outline-none",
        className,
      )}
      style={{ height: SCROLL_LENGTH }}
    >
      <div
        ref={stageRef}
        className={cn(
          "pho-book-stage pointer-events-auto bg-cream",
          reading && "cursor-pointer",
        )}
        data-narrow={narrow || undefined}
        onClick={onStageClick}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <BookSpreads3D headingId={headingId} greetingRef={greetingRef} />

        <div
          ref={glRef}
          className="pointer-events-none absolute inset-0"
          style={{ opacity: 0, visibility: "hidden" }}
        >
          {webgl && near ? (
            <Suspense fallback={null}>
              <BookScene onReady={onScene} className="absolute inset-0" />
            </Suspense>
          ) : null}
        </div>

        <div className="pho-book-ui">
          <p
            ref={hintRef}
            className="pho-caps text-[0.72rem] text-ink-soft"
            aria-hidden="true"
          >
            {t("hint")}
          </p>
          <OpenAction onOpen={openBook} openRef={openRef} />
          <div
            role="group"
            aria-label={t("nav.label")}
            className={cn(
              "flex items-center gap-4 transition-opacity duration-500",
              reading
                ? "opacity-100"
                : "pointer-events-none invisible opacity-0",
            )}
          >
            <button
              type="button"
              className={NAV_BUTTON}
              onClick={() => goTo(stop - 1)}
              disabled={stop === 0}
              aria-label={t("actions.prev")}
              title={t("actions.prev")}
            >
              <Chevron dir="left" />
            </button>
            <p
              aria-live="polite"
              className="pho-caps min-w-[7.5rem] text-center text-[0.7rem] text-ink-soft"
            >
              {t("nav.page", {
                pages: stopPages(stops[stop], narrow),
                total: LAST_PAGE.n,
              })}
            </p>
            <button
              type="button"
              className={NAV_BUTTON}
              onClick={() => goTo(stop + 1)}
              disabled={stop === stops.length - 1}
              aria-label={t("actions.next")}
              title={t("actions.next")}
            >
              <Chevron dir="right" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------ reduced motion */

function BookStatic({ id = "book", className }: BookSectionProps) {
  const narrow = useMediaQuery(BOOK_NARROW_QUERY);
  const headingId = `${id}-title`;
  const rootRef = useRef<HTMLElement>(null);
  const spreadRef = useRef<HTMLDivElement>(null);
  const greetingRef = useRef<HTMLHeadingElement>(null);

  // Plain crossfades as each panel arrives (opacity only: no flips, no tilt, no scrub).
  useGSAP(
    () => {
      for (const panel of gsap.utils.toArray<HTMLElement>(
        "[data-book-panel]",
      )) {
        gsap.fromTo(
          panel,
          { opacity: 0 },
          {
            opacity: 1,
            duration: 0.35,
            ease: "none",
            scrollTrigger: {
              trigger: panel,
              start: "top 85%",
              toggleActions: "play none none reverse",
            },
          },
        );
      }
    },
    { scope: rootRef },
  );

  return (
    <section
      ref={rootRef}
      id={id}
      data-header-theme="light"
      aria-labelledby={headingId}
      tabIndex={-1}
      className={cn(
        "relative bg-cream px-5 py-24 text-ink outline-none",
        className,
      )}
    >
      <BookPanels
        headingId={headingId}
        greetingRef={greetingRef}
        narrow={narrow}
        spreadRef={spreadRef}
        actions={
          <OpenAction
            onOpen={() =>
              spreadRef.current &&
              scrollToTarget(spreadRef.current, {
                offset: -48,
                focus: greetingRef.current,
              })
            }
          />
        }
      />
    </section>
  );
}

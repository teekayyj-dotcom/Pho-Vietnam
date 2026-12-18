/**
 * The DOM book: the printed book's own pages (pages.ts: docs/references/Assest/sach pho song ngu.pdf), page for
 * page.
 *
 * - `BookSpreads3D`: the CSS 3D book after the CodePen technique (book-flow-research §4b): a back board, a
 *   page block with a visible edge, the front cover as a two-sided leaf (outside: the cover, inside: page 2),
 *   then one two-sided leaf per turn (page 3 / 4, 5 / 6 … 33 / 34) and the last page (35) under them all.
 *   It is driven entirely by BookSection (styles written per frame), and doubles as the no-WebGL book.
 * - `BookPanels`: reduced motion, the same pages as flat stacked spreads.
 *
 * The pages' text is in the pictures; each page carries a description (alt), and page 2 a heading for readers
 * (where "Open the book" moves the focus).
 *
 * DOM order = reading order: cover → page 2 → page 3 … → page 35.
 */
import type { ReactNode, Ref } from "react";
import { useTranslation } from "react-i18next";

import "./book.css";
import {
  type BookPage,
  COVER,
  LAST_PAGE,
  LEAVES,
  PAGE_PX,
  SPREADS,
  TITLE_PAGE,
} from "./pages";

/** The picture's displayed width: one page of the framed spread (wide) or the page in view (narrow). */
const SIZES = "(max-width: 767px) 94vw, (max-aspect-ratio: 1/1) 94vw, 46vw";

/** Typed `t` takes literal keys only; the page keys are built from numbers. */
type LooseT = (key: string) => string;

/* ------------------------------------------------------------------------------ cover */

export function CoverFace({ headingId }: { headingId?: string }) {
  const { t } = useTranslation("book");
  return (
    <div className="pho-cover">
      {/* The printed front cover: its own title and logo, so the heading is for readers only. */}
      <img
        className="is-art"
        src={COVER.src}
        srcSet={COVER.srcSet}
        sizes={SIZES}
        alt={t("cover.artAlt")}
        width={PAGE_PX.w}
        height={PAGE_PX.h}
        decoding="async"
      />
      <h2 id={headingId} className="sr-only">
        {t("cover.title")}
      </h2>
    </div>
  );
}

/* ------------------------------------------------------------------------------ pages */

interface PageProps {
  page: BookPage;
  /** Where the binding is. */
  spine: "left" | "right";
  /** Fetched with the section; later pages wait until they are near the screen. */
  eager?: boolean;
  children?: ReactNode;
}

/** One printed page: the picture fills it. */
function PhotoPage({ page, spine, eager, children }: PageProps) {
  const { t } = useTranslation("book");
  return (
    <div
      className="pho-page pho-photo-page"
      data-spine={spine}
      // The title page is printed on the cover's teal: the paper behind it matches, so no light rim shows.
      data-tone={page === TITLE_PAGE ? "board" : undefined}
    >
      <img
        src={page.src}
        srcSet={page.srcSet}
        sizes={SIZES}
        alt={(t as unknown as LooseT)(`pages.${page.n}`)}
        width={PAGE_PX.w}
        height={PAGE_PX.h}
        loading={eager ? undefined : "lazy"}
        decoding="async"
      />
      {children}
    </div>
  );
}

/** The blank inside of the front cover (spread 1, left): plain paper. */
function BlankPage({ spine }: { spine: "left" | "right" }) {
  return <div className="pho-page" data-spine={spine} aria-hidden="true" />;
}

/** The title page, the first right-hand page. Its heading takes the focus on "Open". */
function TitlePage({
  headingRef,
  eager,
}: {
  headingRef?: Ref<HTMLHeadingElement>;
  eager?: boolean;
}) {
  const { t } = useTranslation("book");
  return (
    <PhotoPage page={TITLE_PAGE} spine="left" eager={eager}>
      <h3 ref={headingRef} tabIndex={-1} className="sr-only">
        {t("inside.title")}
      </h3>
    </PhotoPage>
  );
}

/** A spread's page, or the blank inside of the cover. */
function SpreadPage({
  page,
  spine,
  eager,
}: {
  page: BookPage | null;
  spine: "left" | "right";
  eager?: boolean;
}) {
  return page ? (
    <PhotoPage page={page} spine={spine} eager={eager} />
  ) : (
    <BlankPage spine={spine} />
  );
}

/* ------------------------------------------------------------------------------ 3D book */

export interface BookSpreadsProps {
  headingId: string;
  greetingRef?: Ref<HTMLHeadingElement>;
}

/**
 * Styles of `[data-book=…]` parts are written per frame by BookSection: wrap (pose), cover (hinge + angle),
 * each leaf (turn, and hidden while out of sight), under (page lift), the shades, shadow-left.
 */
export function BookSpreads3D({ headingId, greetingRef }: BookSpreadsProps) {
  return (
    <div className="pho-book-scene" data-book="scene">
      <div className="pho-book-wrap" data-book="wrap">
        <div className="pho-book-shadow is-right" aria-hidden="true" />
        <div
          className="pho-book-shadow is-left"
          data-book="shadow-left"
          aria-hidden="true"
        />

        <div className="pho-book-board" data-book="board" aria-hidden="true">
          <span className="pho-book-edge" data-book="board-edge" />
        </div>
        <div
          className="pho-book-block-edge"
          data-book="block-edge"
          aria-hidden="true"
        />

        {/* Front cover: outside = the cover, inside = spread 1's left page (blank). */}
        <div className="pho-book-cover" data-book="cover">
          <div className="pho-book-face is-front">
            <CoverFace headingId={headingId} />
            <span
              className="pho-book-shade"
              data-book="shade-cover-front"
              aria-hidden="true"
            />
          </div>
          <div className="pho-book-face is-back">
            <div className="pho-book-endpaper">
              <SpreadPage page={SPREADS[0][0]} spine="right" eager />
            </div>
            <span
              className="pho-book-shade"
              data-side="left"
              data-book="shade-cover-back"
              aria-hidden="true"
            />
          </div>
          <span className="pho-book-edge" aria-hidden="true" />
        </div>

        {/* The leaves, first on top: a right-hand page on the front, the next left-hand page on the back. */}
        {LEAVES.map((leaf, j) => (
          <div key={leaf.front.n} className="pho-book-leaf" data-book="leaf">
            <div className="pho-book-face is-front">
              {leaf.front === TITLE_PAGE ? (
                <TitlePage headingRef={greetingRef} eager />
              ) : (
                <PhotoPage page={leaf.front} spine="left" eager={j === 0} />
              )}
              <span
                className="pho-book-shade"
                data-shade="front"
                aria-hidden="true"
              />
            </div>
            <div className="pho-book-face is-back">
              <PhotoPage page={leaf.back} spine="right" eager={j === 0} />
              <span
                className="pho-book-shade"
                data-side="left"
                data-shade="back"
                aria-hidden="true"
              />
            </div>
          </div>
        ))}

        {/* Under the last leaf: the last page. */}
        <div className="pho-book-under" data-book="under">
          <div className="pho-book-face">
            <PhotoPage page={LAST_PAGE} spine="left" />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------ reduced motion */

export interface BookPanelsProps extends BookSpreadsProps {
  narrow: boolean;
  actions: ReactNode;
  spreadRef?: Ref<HTMLDivElement>;
}

/** Reduced motion: the cover, then every spread as a plain panel (BookSection fades them in). */
export function BookPanels({
  headingId,
  greetingRef,
  narrow,
  actions,
  spreadRef,
}: BookPanelsProps) {
  return (
    <div
      className="pho-book-flat flex flex-col items-center gap-14"
      data-narrow={narrow || undefined}
    >
      <div data-book-panel="" className="flex flex-col items-center gap-8">
        <div className="pho-flat-cover">
          <CoverFace headingId={headingId} />
        </div>
        {actions}
      </div>
      {SPREADS.map(([left, right], i) => (
        <div
          key={right.n}
          data-book-panel=""
          ref={i === 0 ? spreadRef : undefined}
          className="pho-flat-spread"
        >
          {/* The blank inside of the cover is left out here: the title page stands alone. */}
          {left ? <PhotoPage page={left} spine="right" /> : null}
          {right === TITLE_PAGE ? (
            <TitlePage headingRef={greetingRef} eager />
          ) : (
            <PhotoPage page={right} spine="left" eager={i === 0} />
          )}
        </div>
      ))}
    </div>
  );
}

import type { ComponentProps } from "react";

import { GARMENT_PATHS, GarmentFlat, type Garment } from "@/components/ui/GarmentPlaceholder";
import { cx } from "@/lib/cx";
import type { ChapterView, PictureView, TechPackExcerptView } from "@/lib/data/public";
import { paragraphsOf } from "@/lib/pdf/layout";
import type { Hex } from "@/lib/types";

import { MeasurementTable } from "./MeasurementTable";
import { PaletteList } from "./PaletteList";
import { Picture } from "./Picture";
import { RevealGroup } from "./RevealGroup";
import type { ChapterLayout } from "./template-look";

export interface ChapterProps extends Omit<ComponentProps<"section">, "children" | "id"> {
  chapter: ChapterView;
  /**
   * How the pictures sit (the project's template, template-look.ts): beside the text (the
   * approved page, the default), beside it on the left, or in a line-up under it (Runway).
   */
  layout?: ChapterLayout;
  /** The page color, for palette chips that would melt into it (outlined). Templates only. */
  paletteEdge?: Hex;
  /**
   * The picture already loaded at the top of the page (the hero, which the final looks
   * repeat): loaded with the page here too. It costs nothing (the same file), and Next's LCP
   * check, which keeps one entry per src, then never takes the hero for a lazy picture.
   */
  eagerSrc?: string | null;
}

// Every chapter is one section, padded rather than spaced with margins, so the chapters
// touch and ChapterNav's scroll tracking always has exactly one of them under its line.
// scroll-mt clears the sticky ChapterNav: its measured height (--chapter-nav-height, which
// ChapterNav keeps on the wrapper they share), since two-line labels and the tablet chips of
// a long project change it. Until that is measured: 36px chips + 2 x 16px on phones; from
// 768px a 1px rule, 16 + 15 (mono 12) + 4 + 20 (15px label) + 16, and a 1px rule
// (Portfolio.dc.html:51).
const section =
  "scroll-mt-[var(--chapter-nav-height,68px)] px-5 outline-none md:scroll-mt-[var(--chapter-nav-height,73px)] md:px-20";

// Chapter headings: serif 40 (1.05) as in Portfolio.dc.html:63 and :91; 28 on phones, under
// the 30px project title.
const heading = "font-serif text-28 leading-[1.05] md:text-40 md:leading-[1.05]";

/**
 * Where each picture sits in the standard 3-column grid, whose rows are all one tile tall.
 * Full rows of three are single cells (the mood board, Portfolio.dc.html:72-79). A lone
 * picture is a wide plate over two columns, with the third left open. Pictures left over
 * after the full rows take wider cells so no row ends in a gap: a pair is wide and narrow,
 * and a single turns the last two rows into wide-narrow, narrow-wide.
 */
function standardSpans(count: number): string[] {
  if (count === 1) return ["col-span-2"];
  const spans = Array<string>(count).fill("");
  const rest = count % 3;
  if (rest === 2) spans[count - 2] = "col-span-2";
  if (rest === 1) {
    spans[count - 4] = "col-span-2";
    spans[count - 1] = "col-span-2";
  }
  return spans;
}

/** Final looks: two columns of tall tiles; with an odd count the first one takes the row. */
function finalSpans(count: number): string[] {
  return Array.from({ length: count }, (_, index) =>
    index === 0 && count % 2 === 1 ? "col-span-2" : "",
  );
}

// Rows follow the column width so the tiles keep the mockup's shape at every width: from
// 768px a third of the grid less the gaps, times 15/14, which is 280 x 300 at 1440
// (Portfolio.dc.html:73); 110px on phones (MobilePortfolio.dc.html:37-40). Final looks are
// 4:5, like the photos they stand in for. cqw is the width of the @container around the grid.
const STANDARD_GRID =
  "grid grid-cols-3 gap-1.5 auto-rows-[110px] md:gap-3 md:auto-rows-[calc((100cqw_-_24px)*5/14)]";
const FINAL_GRID =
  "grid grid-cols-2 gap-1.5 auto-rows-[calc((100cqw_-_6px)*5/8)] md:gap-3 md:auto-rows-[calc((100cqw_-_12px)*5/8)]";

/** The chapter's pictures, grouped for screen readers under the chapter's label and count. */
function PictureGrid({
  pictures,
  final,
  label,
  eagerSrc,
}: {
  pictures: PictureView[];
  final: boolean;
  label: string;
  eagerSrc?: string | null;
}) {
  const count = pictures.length;
  const spans = final ? finalSpans(count) : standardSpans(count);
  return (
    <div className="@container min-w-0 flex-1">
      <RevealGroup
        role="group"
        aria-label={`${label}, ${count} ${count === 1 ? "picture" : "pictures"}`}
        className={final ? FINAL_GRID : STANDARD_GRID}
      >
        {pictures.map((picture, index) => (
          <div key={`${picture.id}-${index}`} data-draw-in="" className={cx("min-w-0", spans[index])}>
            <Picture picture={picture} eager={!!eagerSrc && picture.src === eagerSrc} className="size-full" />
          </div>
        ))}
      </RevealGroup>
    </div>
  );
}

// Runway's line-up ("Full-height looks in sequence, like a show line-up"): under the text,
// two tall 2:3 tiles a row on phones, four from 768px.
const LINEUP_GRID = "grid grid-cols-2 gap-1.5 md:grid-cols-4 md:gap-3";

/** The chapter's pictures in a line-up under its text (the Runway template). */
function LineupGrid({ pictures, label, eagerSrc }: { pictures: PictureView[]; label: string; eagerSrc?: string | null }) {
  const count = pictures.length;
  return (
    <RevealGroup
      role="group"
      aria-label={`${label}, ${count} ${count === 1 ? "picture" : "pictures"}`}
      className={cx("mt-6 md:mt-10", LINEUP_GRID)}
    >
      {pictures.map((picture, index) => (
        <div key={`${picture.id}-${index}`} data-draw-in="" className="min-w-0">
          <Picture picture={picture} eager={!!eagerSrc && picture.src === eagerSrc} className="aspect-[2/3] w-full" />
        </div>
      ))}
    </RevealGroup>
  );
}

/**
 * The student's text, a paragraph per blank line (single line breaks kept), each a <p> with
 * the given classes, so a one-paragraph text is the same single <p> as before.
 */
function BodyText({ body, className }: { body: string; className: string }) {
  return paragraphsOf(body).map((paragraph, index) => (
    <p key={index} className={cx(className, "whitespace-pre-line")}>
      {paragraph}
    </p>
  ));
}

/** The chapter's label for screen readers when the visible heading is a custom title. */
function HeadingText({ chapter, text }: { chapter: ChapterView; text: string }) {
  return text === chapter.label ? (
    text
  ) : (
    <>
      <span className="sr-only">{`${chapter.label}: `}</span>
      {text}
    </>
  );
}

// The panel behind the tech pack flat (Portfolio.dc.html:83). It stands in for the student's
// photo of the look, which the 3D viewer will show, so it is set inline like any student
// color, never as a token. Light lines come from its data-surface="dark".
const LOOK_TILE: Hex = "#1E1F26";

// The center-front line drawn on the tech pack flat (Portfolio.dc.html:84), where the mockups
// give one. Other garments show their own construction line.
const CENTER_FRONT: Partial<Record<Garment, string>> = { dress: "M50 12 L50 132" };

/** Seams and center lines on the tech pack flat, dashed 2 2 as in Portfolio.dc.html:84. */
function TechPackLines({ garment }: { garment: Garment }) {
  const flat = GARMENT_PATHS[garment];
  const center = CENTER_FRONT[garment];
  return (
    <>
      <path d={flat.detail} strokeDasharray={flat.seam ? "2 2" : undefined} />
      {center && <path d={center} strokeDasharray="2 2" />}
    </>
  );
}

function TechPack({
  chapter,
  techPack,
  headingId,
  reverse,
}: {
  chapter: ChapterView;
  techPack: TechPackExcerptView;
  headingId: string;
  reverse: boolean;
}) {
  return (
    <div className={cx("flex flex-col gap-6 lg:flex-row lg:gap-10", reverse && "lg:flex-row-reverse")}>
      {/* The flat on the look tile (Portfolio.dc.html:83-84), light lines via the dark
          surface's ink. On a dark portfolio (#15161C) the tile still reads as a raised panel.
          "View in 3D" and "View in your room (AR)" wait for the 3D viewer (SCREENS.md, 2). */}
      <div
        data-surface="dark"
        className="flex h-[300px] items-center justify-center md:h-[440px] lg:min-w-0 lg:flex-1"
        style={{ backgroundColor: LOOK_TILE }}
      >
        <GarmentFlat
          garment={techPack.garment}
          tone="ink"
          strokeWidth={0.7}
          detail={false}
          aria-label={`Front flat of ${techPack.lookName}`}
          className="h-[219px] w-[157px] max-md:[stroke-width:1] md:h-[322px] md:w-[230px]"
        >
          <TechPackLines garment={techPack.garment} />
        </GarmentFlat>
      </div>

      <div className="flex shrink-0 flex-col gap-3.5 lg:w-[420px] xl:w-[520px]">
        <h3 id={headingId} className={heading}>
          <HeadingText chapter={chapter} text={techPack.lookName} />
        </h3>
        {chapter.body && <BodyText body={chapter.body} className="text-16 leading-[1.6] text-ink-2" />}
        <p className="text-16 leading-[1.6] text-ink-2">
          Excerpt from the tech pack. Full pack in the PDF.
        </p>
        <MeasurementTable
          sizes={techPack.sizes}
          rows={techPack.rows}
          caption={`Measurements for ${techPack.lookName}, in centimetres`}
        />
        <p className="font-mono text-12 text-chalk">All measurements in cm</p>
      </div>
    </div>
  );
}

/**
 * One chapter of a project page, anchored at `chapter.anchor` for ChapterNav.
 *
 * - Standard (Portfolio.dc.html:61-80): a 360px column with the chapter title in serif 40,
 *   the student's text and, in the mood board, the named palette; beside it the pictures in
 *   a 3-column grid of 300px tiles. Below 1024px the grid moves under the text; phones keep
 *   three columns of 110px tiles with 6px gaps.
 * - Final looks: the same column beside a 2-column grid of taller 4:5 tiles, with the
 *   garment flat on the look.
 * - Tech pack (Portfolio.dc.html:82-109): the flat on a dark tile beside the look name and
 *   the measurement excerpt. Stacked on phones, the tile 300px tall.
 *
 * A template's page (template-look.ts) may set the pictures on the left of the text from
 * 1024px ("beside-reverse", Zine and Craft; phones still read the text first), or in a
 * line-up of tall tiles under the text ("lineup", Runway; a tech pack chapter keeps its
 * layout, as in the PDF). Without a layout it is the approved page above.
 *
 * Pictures reveal as they scroll into view (RevealGroup). The section takes focus when
 * ChapterNav jumps to it, without a ring: it is a destination, not a control.
 */
export function Chapter({ chapter, layout = "beside", paletteEdge, eagerSrc, className, ...props }: ChapterProps) {
  const headingId = `${chapter.anchor}-heading`;
  const { techPack, pictures, palette } = chapter;
  const reverse = layout === "beside-reverse";

  if (techPack) {
    return (
      <section
        {...props}
        id={chapter.anchor}
        tabIndex={-1}
        aria-labelledby={headingId}
        className={cx(section, "pt-10 md:pt-18", className)}
      >
        <TechPack chapter={chapter} techPack={techPack} headingId={headingId} reverse={reverse} />
        {pictures.length > 0 && (
          <div className="mt-6 flex md:mt-10">
            <PictureGrid pictures={pictures} final={false} label={chapter.label} eagerSrc={eagerSrc} />
          </div>
        )}
      </section>
    );
  }

  const title = chapter.title ?? chapter.label;
  const headingEl = (
    <h3 id={headingId} className={heading}>
      <HeadingText chapter={chapter} text={title} />
    </h3>
  );
  const body = chapter.body && (
    <BodyText body={chapter.body} className="max-w-[560px] text-16 leading-[1.65] text-ink-2" />
  );
  const paletteList = palette && palette.length > 0 && (
    <PaletteList palette={palette} edgeAgainst={paletteEdge} className="pt-2" />
  );

  if (layout === "lineup" && pictures.length > 0) {
    return (
      <section
        {...props}
        id={chapter.anchor}
        tabIndex={-1}
        aria-labelledby={headingId}
        className={cx(section, "pt-10 md:pt-14", className)}
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:justify-between lg:gap-10">
          <div className="shrink-0 lg:w-[300px] xl:w-[360px]">{headingEl}</div>
          {(body || paletteList) && (
            <div className="flex max-w-[560px] min-w-0 flex-col gap-4">
              {body}
              {paletteList}
            </div>
          )}
        </div>
        <LineupGrid pictures={pictures} label={chapter.label} eagerSrc={eagerSrc} />
      </section>
    );
  }

  return (
    <section
      {...props}
      id={chapter.anchor}
      tabIndex={-1}
      aria-labelledby={headingId}
      className={cx(section, "pt-10 md:pt-14", className)}
    >
      {/* Reversed only with pictures to put first: a text-only chapter stays on the left. */}
      <div
        className={cx(
          "flex flex-col gap-6 lg:flex-row lg:gap-10 xl:gap-14",
          reverse && pictures.length > 0 && "lg:flex-row-reverse",
        )}
      >
        <div className="flex shrink-0 flex-col gap-4 lg:w-[300px] xl:w-[360px]">
          {headingEl}
          {body}
          {paletteList}
        </div>
        {pictures.length > 0 && (
          <PictureGrid
            pictures={pictures}
            final={chapter.stage === "final"}
            label={chapter.label}
            eagerSrc={eagerSrc}
          />
        )}
      </div>
    </section>
  );
}

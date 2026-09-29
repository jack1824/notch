import type { ComponentProps, CSSProperties } from "react";
import Link from "next/link";
import { Rotate3d } from "lucide-react";

import { MotionPreviewDialog } from "@/components/motion/MotionPreviewDialog";
import { Button } from "@/components/ui/Button";
import { GARMENT_PATHS } from "@/components/ui/GarmentPlaceholder";
import { SpecLabel } from "@/components/ui/SpecLabel";
import { cx } from "@/lib/cx";
import type { ShowcaseEntryView } from "@/lib/data/public";
import styles from "./Hero.module.css";

// The homepage hero (Main.dc.html:44-84; docs/SCREENS.md, Homepage 2). Left, the headline,
// lede, two buttons and the "Free for students" line, centered against the right: a 640px
// dotted panel with the featured garment annotated like a tech pack (three leader-line spec
// labels, the CB length measure), its caption and "Turn in 3D", which opens the motion
// preview of that garment.
//
// A server component: the load sequence is CSS (Hero.module.css) and plays from first paint.
// The headline is split into words here, each in a clipping mask so it can rise into place;
// screen readers get the sentence whole.
//
// Layout: at 1440 exactly the mockup (72px 64px 56px padding, 64px gap, a 642px panel,
// 640 inside its border). From lg the two columns sit side by side and the panel shrinks
// with the viewport under 1440 (44.6vw); the headline steps 72, 88, 112px with the column
// left beside it, so it always breaks in two lines. Under lg the columns stack, the panel
// below the text: 640 wide from md, the full width on phones. The drawing is on a 640 x 640
// stage that scales with the panel (see .stage), so the composition holds at every size.
//
// The panel is a <figure>: the drawing, its specs and the caption row (the figcaption). Under
// 568px across (phones, and lg up to 1273px) the spec labels would shrink past reading size
// or run over the garment, so the drawing keeps its dots and leaders with a letter key (A, B,
// C) and the specs are listed under the panel. At 568px and wider the labels sit on the
// drawing, never under 11px, and the caption row moves inside the panel's bottom edge.

const HEADLINE = "Your process is the portfolio";
const WORDS = HEADLINE.split(" ");

const LEDE =
  "Collect inspiration, build your projects, publish a portfolio that reads like an editorial, and get found by the brands hiring designers.";

// The dress flat with the Bagru block print from Main.dc.html:55-60. The print color is part
// of the illustration, like the student's garment color, so it is set as an SVG attribute.
const DRESS = GARMENT_PATHS.dress;
const PRINT_ID = "hero-block-print";
const PRINT_COLOR = "#E9C9A8";

/** A length in stage pixels (the mockup's 640 x 640 panel), at the panel's current size. */
const u = (px: number) => `calc(${px} * var(--u))`;

const STAGE = 640;
/** The leader dot's diameter on the stage. */
const DOT = 7;
/** Half the mockup label's height (12px text at line height 1.3, 2px padding above and below). */
const HALF_LABEL = 9.8;

interface Note {
  /** Its letter on the drawing and in the key, when the panel is too narrow for the text. */
  code: string;
  text: string;
  /** "end": the label left of the garment, [label][line][dot]. "start": right of it. */
  side: "end" | "start";
  /** The label's outer edge, inset from the panel side it faces, in stage pixels. */
  edge: number;
  /** The dot's left edge, in stage pixels: its point on the garment. */
  dot: number;
  /** The label's top in the mockup, in stage pixels. */
  top: number;
  /** When its leader starts to grow. */
  delay: number;
}

// Main.dc.html:61-75. Each dot lands on the garment: the neckline, the bodice print, the
// khadi skirt. The dots and the label edges are pinned to their mockup points and the leader
// takes the room between them, so a label that grows past its 12px stage size (its 11px
// floor on a smaller panel) shortens its leader instead of pushing its dot off the garment.
// "Bagru hand-block print" ends 20px further in than the mockup's right: 28, where it ran
// 10px over the CB measure line (Main.dc.html:76); its dot is on the mockup's point.
const NOTES: Note[] = [
  {
    code: "A",
    text: "Neckline, hand-rolled edge",
    side: "end",
    edge: 32,
    dot: 417.2,
    top: 96,
    delay: 1000,
  },
  {
    code: "B",
    text: "Bagru hand-block print",
    side: "start",
    edge: 48,
    dot: 298.6,
    top: 238,
    delay: 1120,
  },
  {
    code: "C",
    text: "Khadi, 60s count",
    side: "end",
    edge: 32,
    dot: 325.2,
    top: 372,
    delay: 1240,
  },
];

/** The note's box on the stage: from the label's edge to the dot's far side. */
function notePlace({ side, edge, dot, top }: Note): CSSProperties {
  const [left, right] = side === "end" ? [edge, STAGE - dot - DOT] : [dot, edge];
  // The note is centered on the mockup label's middle (see .note), so the dot stays on its
  // point when the label is taller than the stage size.
  return { left: u(left), right: u(right), top: u(top + HALF_LABEL) };
}

const CAPTION_ID = "hero-caption";

export interface HeroProps extends Omit<ComponentProps<"section">, "children"> {
  /** The featured graduate-show entry: Monsoon by Aditi Rao, the first showcase entry. */
  feature: ShowcaseEntryView;
}

export function Hero({ feature, className, ...props }: HeroProps) {
  const { card } = feature;
  const discipline = card.owner.discipline.toLowerCase();
  const caption = `${card.title}. ${card.owner.fullName}, ${discipline}`;
  // The ad carries the short title, the part before the first comma ("Monsoon").
  const shortTitle = card.title.split(",")[0].trim();

  return (
    <section
      {...props}
      className={cx(
        "mx-auto flex max-w-[1440px] flex-col gap-10 px-5 pt-10 pb-12 md:gap-14 md:px-16 md:pt-16 md:pb-14 lg:flex-row lg:items-stretch lg:gap-16 lg:pt-18",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-6 md:gap-7">
        {/* The steps are 1120px and 1344px, written in rem like the theme breakpoints: Tailwind
            orders px breakpoints before rem ones, so min-[1344px] would lose to lg:. */}
        <h1 className="font-serif text-56 leading-[0.92] tracking-[-1px] text-balance md:text-88 lg:text-72 min-[70rem]:text-88 min-[84rem]:text-112">
          <span className="sr-only">{HEADLINE}</span>
          <span aria-hidden="true">
            {WORDS.map((word, index) => (
              <span key={word}>
                {index > 0 && " "}
                <span className={styles.mask}>
                  <span className={styles.word} style={{ "--i": index } as CSSProperties}>
                    {word}
                  </span>
                </span>
              </span>
            ))}
          </span>
        </h1>

        <p className="max-w-[520px] text-18 text-ink-2 md:text-21">{LEDE}</p>

        <div className="flex flex-col gap-3 sm:flex-row">
          <Button asChild size="lg">
            <Link href="/login">Start your portfolio</Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <a href="#brands">I&apos;m hiring designers</a>
          </Button>
        </div>

        <p className="text-14 text-chalk">Free for students. Brands pay to search and hire.</p>
      </div>

      <figure
        aria-labelledby={CAPTION_ID}
        className="@container/figure relative w-full shrink-0 md:max-w-[642px] lg:w-[min(642px,44.6vw)]"
      >
        <div
          className={cx(
            "relative aspect-square w-full overflow-hidden border border-line bg-board pattern-dots",
            styles.stage,
          )}
        >
          <svg
            viewBox="0 0 100 140"
            role="img"
            aria-label={`Technical flat of the ${shortTitle} dress, annotated with its specs`}
            className="absolute"
            style={{ left: u(155), top: u(70), width: u(330), height: u(462) }}
          >
            <defs>
              <pattern id={PRINT_ID} width="8" height="8" patternUnits="userSpaceOnUse">
                <circle cx="4" cy="4" r="1.3" fill={PRINT_COLOR} />
                <path d="M0 0 L2 2 M6 6 L8 8" stroke={PRINT_COLOR} strokeWidth=".5" />
              </pattern>
            </defs>
            <g className={styles.fill}>
              <path d={DRESS.outline} fill={card.hero.color} />
              <path d={DRESS.outline} fill={`url(#${PRINT_ID})`} />
              <path
                d={DRESS.detail}
                fill="none"
                strokeWidth=".5"
                strokeDasharray="1.5 1.2"
                className="stroke-ink"
              />
            </g>
            <path
              d={DRESS.outline}
              pathLength={1}
              fill="none"
              strokeWidth=".6"
              className={cx("stroke-ink", styles.outline)}
            />
          </svg>

          {/* The centre-back length, measured down the right edge (Main.dc.html:76-77). */}
          <span
            aria-hidden="true"
            className={cx("absolute w-px bg-ink", styles.measure)}
            style={{ right: u(38), top: u(88), bottom: u(76) }}
          />
          <span
            className={cx(
              "absolute font-mono leading-[1.3] whitespace-nowrap text-ink [writing-mode:vertical-rl]",
              styles.measureLabel,
            )}
            style={{ right: u(46), top: u(300) }}
          >
            CB length 104 cm
          </span>

          {NOTES.map((note) => (
            <SpecLabel
              key={note.code}
              // The leader is sized by .note: it fills the room between the label and the dot.
              leader={{ side: note.side, length: "auto" }}
              surface="paper"
              className={cx("absolute whitespace-nowrap", styles.note)}
              style={{ ...notePlace(note), "--delay": `${note.delay}ms` } as CSSProperties}
            >
              <span aria-hidden="true" className="hidden @max-[568px]/figure:inline">
                {note.code}
              </span>
              <span className="@max-[568px]/figure:hidden">{note.text}</span>
            </SpecLabel>
          ))}
        </div>

        {/* The key, under 568px across (the figure's width, its border included): the same
            threshold as the letters on the drawing and the caption row's move. */}
        <ol className="mt-4 hidden gap-1.5 border-t border-line pt-3 font-mono text-12 @max-[568px]/figure:grid">
          {NOTES.map(({ code, text }) => (
            <li key={code} className="flex gap-2.5">
              <span aria-hidden="true" className="text-indigo">
                {code}
              </span>
              <span className="text-ink-2">{text}</span>
            </li>
          ))}
        </ol>

        <figcaption className="mt-4 flex items-center justify-between gap-4 @min-[568px]/figure:absolute @min-[568px]/figure:inset-x-[25px] @min-[568px]/figure:bottom-[21px] @min-[568px]/figure:mt-0">
          <p id={CAPTION_ID} className="min-w-0 text-14 leading-[normal] text-balance text-ink-2">
            {caption}
          </p>
          <MotionPreviewDialog
            garment={card.hero.garment ?? "dress"}
            color={card.hero.color}
            title={shortTitle}
            subtitle={`${card.owner.fullName}, ${discipline}`}
          >
            <Button variant="outline" size="sm" icon={Rotate3d} className="shrink-0 bg-card">
              Turn in 3D
            </Button>
          </MotionPreviewDialog>
        </figcaption>
      </figure>
    </section>
  );
}

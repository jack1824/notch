"use client";

import { useEffect, useRef, useState, type ComponentProps, type MouseEvent } from "react";

import { cx } from "@/lib/cx";
import type { ChapterView } from "@/lib/data/public";
import { MOTION_QUERIES, useGSAP } from "@/lib/gsap";
import { ScrollTrigger } from "@/lib/gsap/scroll-trigger";
import { widestLine } from "@/lib/label-lines";

export interface ChapterNavProps extends Omit<ComponentProps<"nav">, "children" | "ref"> {
  /** The project's chapters, only those with content (getProjectPage already filters). */
  chapters: Pick<ChapterView, "anchor" | "number" | "label">[];
}

/** A chapter becomes active when its top passes this percent of the viewport height. */
const ACTIVE_LINE = 40;

/**
 * The classes that turn the phone's chip row into the desktop columns: from 768px for up to
 * seven chapters (M2, Portfolio.dc.html), from 1280px for more (a Textile project's eight, a
 * Fashion Design project's nine). Eight columns, none wider than a seventh, hold every
 * template label in two lines at 15px only from about 1140px ("Repeats, colorways" is 131px
 * in semibold), so below 1280 a longer project keeps the chip row. Written out for each
 * breakpoint, since Tailwind only builds the classes it finds whole.
 */
const COLUMNS = {
  md: {
    // Phones: the rule shows only while stuck. It is drawn inside the 16px padding under
    // the chips, so the bar keeps its height and nothing below it moves when it sticks. A
    // border, not a fill, so it stays visible in forced colors.
    nav: "max-md:after:absolute max-md:after:inset-x-0 max-md:after:bottom-0 max-md:data-stuck:after:border-t max-md:data-stuck:after:border-line-soft md:mx-20 md:mt-10 md:border-t md:border-b md:border-t-ink md:border-b-line-soft",
    row: "md:snap-none md:gap-0 md:overflow-visible md:p-0",
    item: "md:max-w-[calc(100%/7)] md:flex-1",
    // Number over label, 16px above and below. The mockup sets no line height, so both
    // lines use the font's own (normal). Labels are 14px until 1024, 15px from there.
    link: "md:relative md:h-auto md:w-full md:flex-col md:items-start md:gap-1 md:rounded-none md:border-0 md:bg-transparent md:py-4 md:pr-2 md:pl-0 md:text-14 md:leading-[normal] md:whitespace-normal md:text-ink md:hover:text-indigo lg:text-15",
    // The 3px indigo bar inside the top edge and a 600 label.
    current:
      "md:font-semibold md:before:absolute md:before:inset-x-0 md:before:top-0 md:before:h-0.75 md:before:bg-indigo",
    // Forced colors drop fills, which would hide the active chapter. It keeps the system
    // highlight pair instead (system color keywords, not brand colors), as a pressed Chip does.
    forced:
      "max-md:forced-colors:bg-[Highlight] max-md:forced-colors:text-[HighlightText] max-md:forced-colors:forced-color-adjust-none md:forced-colors:before:bg-[Highlight] md:forced-colors:before:forced-color-adjust-none",
    number: "md:block md:leading-[normal]",
    sizer: "md:block",
  },
  xl: {
    // Tablets and small laptops keep the chips, lined up with the chapters' 80px margins
    // and 16px further from the description above than on phones.
    nav: "max-xl:after:absolute max-xl:after:inset-x-0 max-xl:after:bottom-0 max-xl:data-stuck:after:border-t max-xl:data-stuck:after:border-line-soft md:mt-4 xl:mx-20 xl:mt-10 xl:border-t xl:border-b xl:border-t-ink xl:border-b-line-soft",
    row: "md:scroll-px-20 md:px-20 xl:snap-none xl:gap-0 xl:overflow-visible xl:p-0",
    item: "xl:max-w-[calc(100%/7)] xl:flex-1",
    link: "xl:relative xl:h-auto xl:w-full xl:flex-col xl:items-start xl:gap-1 xl:rounded-none xl:border-0 xl:bg-transparent xl:py-4 xl:pr-2 xl:pl-0 xl:text-15 xl:leading-[normal] xl:whitespace-normal xl:text-ink xl:hover:text-indigo",
    current:
      "xl:font-semibold xl:before:absolute xl:before:inset-x-0 xl:before:top-0 xl:before:h-0.75 xl:before:bg-indigo",
    forced:
      "max-xl:forced-colors:bg-[Highlight] max-xl:forced-colors:text-[HighlightText] max-xl:forced-colors:forced-color-adjust-none xl:forced-colors:before:bg-[Highlight] xl:forced-colors:before:forced-color-adjust-none",
    number: "xl:block xl:leading-[normal]",
    sizer: "xl:block",
  },
} as const;

/**
 * The chapter nav on a project page (docs/SCREENS.md, 2). Sticky at the top of the window
 * while the chapters scroll under it, one link per chapter.
 *
 * - Desktop (Portfolio.dc.html:51-59): an ink rule above, a line-soft rule below, a mono
 *   number over each label. The chapters share the width, none wider than a seventh, so a
 *   project with fewer than seven keeps the mockup's columns instead of stretching them,
 *   and eight or nine fit side by side. A label wraps to two lines at most: no column is
 *   narrower than its label's longer line when set in two (a hidden copy holds it open,
 *   src/lib/label-lines.ts). The numbers sit on one line across the top. The active chapter
 *   has a 3px indigo bar inside its top edge, an indigo number and a 600 label.
 * - Phones (MobilePortfolio.dc.html:31-36), and up to 1280px when there are more than seven
 *   chapters: a row of 36px chips that scrolls sideways, the active chip filled with ink.
 *   The row keeps the active chip in view. While the row is stuck at the top, a line-soft
 *   rule under it divides it from the text scrolling beneath.
 *
 * The active chapter follows the scroll (ScrollTrigger): the last chapter whose top has passed
 * 40% of the window; the chapter a link just brought up under the bar, even a short one; and
 * the last chapter once the page cannot scroll further. A link scrolls to its chapter
 * smoothly (instantly with reduced motion); each chapter's scroll margin (Chapter) clears this
 * bar. Without JavaScript the links are plain anchors.
 *
 * Render it in one wrapper with the chapters, so it stops sticking after the last one. It
 * keeps its height in --chapter-nav-height on that wrapper, where each chapter's scroll margin
 * (Chapter) reads it: two-line labels and the tablet chips change it.
 */
export function ChapterNav({ chapters, className, ...props }: ChapterNavProps) {
  const [active, setActive] = useState(0);
  const [stuck, setStuck] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const rowRef = useRef<HTMLOListElement>(null);
  const anchors = chapters.map((chapter) => chapter.anchor).join(" ");
  const layout = COLUMNS[chapters.length > 7 ? "xl" : "md"];

  // The nav's height, for the chapters' scroll margins, kept current through resizes, font
  // loads and the switch between chips and columns.
  useEffect(() => {
    const nav = navRef.current;
    const wrapper = nav?.parentElement;
    if (!nav || !wrapper) return;
    const observer = new ResizeObserver(() => {
      wrapper.style.setProperty("--chapter-nav-height", `${nav.offsetHeight}px`);
    });
    observer.observe(nav);
    return () => {
      observer.disconnect();
      wrapper.style.removeProperty("--chapter-nav-height");
    };
  }, []);

  useGSAP(
    () => {
      const sections = anchors
        .split(" ")
        .map((anchor) => document.getElementById(anchor))
        .filter((section): section is HTMLElement => section !== null);
      if (sections.length === 0) return;

      // One trigger per chapter, for where its top meets the 40% line. They hold no
      // callbacks: ScrollTrigger keeps their positions current through resizes and loads.
      const lines = sections.map((section) =>
        ScrollTrigger.create({ trigger: section, start: `top ${ACTIVE_LINE}%`, end: "max" }),
      );

      // Worked out from the scroll position on every scroll update, not from which line was
      // crossed, so a jump across several chapters (a link, the Home key) lands right.
      const update = () => {
        const scroll = lines[0].scroll();
        let index = 0;
        lines.forEach((line, i) => {
          if (scroll >= line.start) index = i;
        });
        // A chapter sitting right under the nav was put there by a link or a shared #anchor:
        // it is the one being read, even when it is too short to reach the line.
        sections.forEach((section, i) => {
          const landing = parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
          if (Math.abs(section.getBoundingClientRect().top - landing) <= 2) index = i;
        });
        // A short last chapter may never reach the line: the end of the page selects it.
        const max = ScrollTrigger.maxScroll(window);
        if (max > 0 && scroll >= max - 2) index = lines.length - 1;
        setActive(index);
        // Stuck: held at the top of the window (top-0) rather than in its place in the page.
        const nav = navRef.current;
        if (nav) setStuck(nav.getBoundingClientRect().top < 1);
      };

      // Created last, so it refreshes after the chapter lines and reads their new positions.
      ScrollTrigger.create({ start: 0, end: "max", onUpdate: update, onRefresh: update });
      update();
      // useGSAP reverts every ScrollTrigger made here when the chapters change or on unmount.
    },
    { dependencies: [anchors], scope: navRef, revertOnUpdate: true },
  );

  // Keep the active chip in view on phones, where the row scrolls sideways. Only the row
  // scrolls, never the page.
  useEffect(() => {
    const row = rowRef.current;
    const chip = row?.children[active] as HTMLElement | undefined;
    if (!row || !chip || row.scrollWidth <= row.clientWidth) return;

    const inset = parseFloat(getComputedStyle(row).paddingLeft) || 0;
    const left = chip.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft;
    const right = left + chip.offsetWidth;
    if (left - inset >= row.scrollLeft && right + inset <= row.scrollLeft + row.clientWidth) return;

    const reduce = window.matchMedia(MOTION_QUERIES.reduceMotion).matches;
    row.scrollTo({ left: left - inset, behavior: reduce ? "instant" : "smooth" });
  }, [active]);

  function goTo(event: MouseEvent<HTMLAnchorElement>, anchor: string) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const section = document.getElementById(anchor);
    if (!section) return;

    event.preventDefault();
    const reduce = window.matchMedia(MOTION_QUERIES.reduceMotion).matches;
    section.scrollIntoView({ behavior: reduce ? "instant" : "smooth", block: "start" });
    // Keep the address shareable, and move keyboard focus to the chapter as the anchor would.
    // A null state is how Next.js takes a native history update into its router.
    window.history.replaceState(null, "", `#${anchor}`);
    section.focus({ preventScroll: true });
  }

  return (
    <nav
      {...props}
      ref={navRef}
      aria-label="Project chapters"
      data-stuck={stuck ? "" : undefined}
      className={cx("sticky top-0 z-10 bg-portfolio print:hidden", layout.nav, className)}
    >
      <ol
        ref={rowRef}
        className={cx(
          "flex snap-x gap-2 overflow-x-auto scroll-px-5 px-5 py-4 scrollbar-none",
          layout.row,
        )}
      >
        {chapters.map((chapter, index) => {
          const current = index === active;
          return (
            <li key={chapter.anchor} className={cx("flex shrink-0 snap-start", layout.item)}>
              <a
                href={`#${chapter.anchor}`}
                aria-current={current ? "true" : undefined}
                onClick={(event) => goTo(event, chapter.anchor)}
                className={cx(
                  // Phones: a 36px chip, 1px line-soft border, 13px. Active: ink fill.
                  "touch-target inline-flex h-9 items-center rounded-full border px-3.5 text-13 whitespace-nowrap transition-colors",
                  current ? "border-ink bg-ink text-on-ink" : "border-line-soft text-ink",
                  layout.link,
                  current && layout.current,
                  current && layout.forced,
                )}
              >
                <span
                  className={cx(
                    "hidden font-mono text-12 font-normal",
                    layout.number,
                    current ? "text-indigo" : "text-chalk",
                  )}
                >
                  {chapter.number}
                </span>
                {/* Never wider than its column: a label longer than two lines can hold there
                    (a long custom one) wraps to a third rather than run into the next. */}
                <span className="max-w-full text-balance">
                  {chapter.label}
                  {/* The label's longer line when set in two, unseen: the column is never
                      narrower, so the label never needs a third line. Semibold, as when
                      active. Columns only; a chip keeps its label on one line. */}
                  <span
                    aria-hidden="true"
                    className={cx("invisible hidden h-0 overflow-hidden font-semibold whitespace-nowrap", layout.sizer)}
                  >
                    {widestLine(chapter.label)}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

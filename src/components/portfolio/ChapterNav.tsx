"use client";

import { useEffect, useRef, useState, type ComponentProps, type MouseEvent } from "react";

import { cx } from "@/lib/cx";
import type { ChapterView } from "@/lib/data/public";
import { MOTION_QUERIES, useGSAP } from "@/lib/gsap";
import { ScrollTrigger } from "@/lib/gsap/scroll-trigger";

export interface ChapterNavProps extends Omit<ComponentProps<"nav">, "children" | "ref"> {
  /** The project's chapters, only those with content (getProjectPage already filters). */
  chapters: Pick<ChapterView, "anchor" | "number" | "label">[];
}

/** A chapter becomes active when its top passes this percent of the viewport height. */
const ACTIVE_LINE = 40;

/**
 * The chapter nav on a project page (docs/SCREENS.md, 2). Sticky at the top of the window
 * while the chapters scroll under it, one link per chapter.
 *
 * - From 768px (Portfolio.dc.html:51-59): an ink rule above, a line-soft rule below, each
 *   chapter a seventh of the width, a mono number over its label. The active one has a 3px
 *   indigo bar inside its top edge, an indigo number and a 600 label.
 * - On phones (MobilePortfolio.dc.html:31-36): a row of 36px chips that scrolls sideways,
 *   the active chip filled with ink. The row keeps the active chip in view. While the row is
 *   stuck at the top, a line-soft rule under it divides it from the text scrolling beneath.
 *
 * The active chapter follows the scroll (ScrollTrigger): the last chapter whose top has passed
 * 40% of the window; the chapter a link just brought up under the bar, even a short one; and
 * the last chapter once the page cannot scroll further. A link scrolls to its chapter
 * smoothly (instantly with reduced motion); each chapter's scroll margin (Chapter) clears this
 * bar. Without JavaScript the links are plain anchors.
 *
 * Render it in one wrapper with the chapters, so it stops sticking after the last one.
 */
export function ChapterNav({ chapters, className, ...props }: ChapterNavProps) {
  const [active, setActive] = useState(0);
  const [stuck, setStuck] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const rowRef = useRef<HTMLOListElement>(null);
  const anchors = chapters.map((chapter) => chapter.anchor).join(" ");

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
      className={cx(
        "sticky top-0 z-10 bg-portfolio print:hidden",
        // Phones: the rule shows only while stuck. It is drawn inside the 16px padding under
        // the chips, so the bar keeps its height and nothing below it moves when it sticks.
        // A border, not a fill, so it stays visible in forced colors.
        "max-md:after:absolute max-md:after:inset-x-0 max-md:after:bottom-0",
        "max-md:data-stuck:after:border-t max-md:data-stuck:after:border-line-soft",
        "md:mx-20 md:mt-10 md:border-t md:border-b md:border-t-ink md:border-b-line-soft",
        className,
      )}
    >
      <ol
        ref={rowRef}
        className={cx(
          "flex snap-x gap-2 overflow-x-auto scroll-px-5 px-5 py-4",
          "scrollbar-none",
          "md:snap-none md:gap-0 md:overflow-visible md:p-0",
        )}
      >
        {chapters.map((chapter, index) => {
          const current = index === active;
          return (
            <li
              key={chapter.anchor}
              // From 768px each chapter takes a seventh of the width, as in the mockup, so a
              // project with fewer chapters keeps the same columns instead of stretching them.
              className="flex shrink-0 snap-start md:max-w-[calc(100%/7)] md:min-w-0 md:flex-1"
            >
              <a
                href={`#${chapter.anchor}`}
                aria-current={current ? "true" : undefined}
                onClick={(event) => goTo(event, chapter.anchor)}
                className={cx(
                  // Phones: a 36px chip, 1px line-soft border, 13px. Active: ink fill.
                  "touch-target inline-flex h-9 items-center rounded-full border px-3.5 text-13 whitespace-nowrap transition-colors",
                  current ? "border-ink bg-ink text-on-ink" : "border-line-soft text-ink",
                  // 768 and up: number over label, 16px above and below, the 3px bar on top. The
                  // mockup sets no line height, so both lines use the font's own (normal). Labels
                  // are 14px until 1024, where a seventh of the width fits "Mood board" at 15.
                  "md:relative md:h-auto md:w-full md:flex-col md:items-start md:gap-1 md:rounded-none md:border-0 md:bg-transparent md:py-4 md:pr-2 md:pl-0 md:text-14 md:leading-[normal] md:text-ink md:hover:text-indigo lg:text-15",
                  current &&
                    "md:font-semibold md:before:absolute md:before:inset-x-0 md:before:top-0 md:before:h-0.75 md:before:bg-indigo",
                  // Forced colors drop fills, which would hide the active chapter. It keeps the
                  // system highlight pair instead (system color keywords, not brand colors),
                  // as a pressed Chip does.
                  current &&
                    "max-md:forced-colors:bg-[Highlight] max-md:forced-colors:text-[HighlightText] max-md:forced-colors:forced-color-adjust-none md:forced-colors:before:bg-[Highlight] md:forced-colors:before:forced-color-adjust-none",
                )}
              >
                <span
                  className={cx(
                    "hidden font-mono text-12 font-normal md:block md:leading-[normal]",
                    current ? "text-indigo" : "text-chalk",
                  )}
                >
                  {chapter.number}
                </span>
                <span>{chapter.label}</span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

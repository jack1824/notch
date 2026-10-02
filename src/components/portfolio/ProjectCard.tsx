import type { ComponentProps } from "react";
import Link from "next/link";
import { Check } from "lucide-react";

import { cx } from "@/lib/cx";
import type { ProjectCardView } from "@/lib/data/public";

import { Picture } from "./Picture";

export interface ProjectCardProps extends ComponentProps<"article"> {
  card: ProjectCardView;
  /**
   * `tile`: a "More work" card (Portfolio.dc.html:114-116), picture over title and one line.
   * `lead`: the portfolio's first project (Portfolio.dc.html:34-49, MobilePortfolio.dc.html:25-32),
   * a full-width picture with the title in serif below. Default `tile`.
   */
  variant?: "tile" | "lead";
  /** The title's heading level. Default h2 for `lead`, h3 for `tile` (under "More work"). */
  headingLevel?: "h2" | "h3";
}

// The card text keeps the mockup's `normal` line height (about 1.3 in Hanken Grotesk), which
// sets the spacing under the picture (Portfolio.dc.html:114-116).
//
// Picture shapes follow the mockup's, not its heights, so they hold at every column width:
// the tile is 411 x 320 (Portfolio.dc.html:114), landscape from 768px up (a fixed 320px
// turned the three tablet columns into portrait slivers); phones keep one 260px column. The
// lead is 720px tall on screen; in print it takes the desktop frame, 1280 x 720, so the
// student's name, the picture and its title fit on the first sheet. Neither card is split
// across two sheets.

/**
 * A published project on a public page, linking to its project page.
 *
 * The tile is one link, so its name is the title and the line under it; the picture inside
 * is decorative there, since the title names it. The lead links its picture and its title:
 * the picture link is a pointer shortcut only (out of the tab order and hidden from screen
 * readers), so keyboard and screen reader users meet one link, the title. Hovering either
 * turns the title indigo (Portfolio.dc.html:14).
 */
export function ProjectCard({
  card,
  variant = "tile",
  headingLevel,
  className,
  ...props
}: ProjectCardProps) {
  const Heading = headingLevel ?? (variant === "lead" ? "h2" : "h3");

  if (variant === "lead") {
    return (
      <article
        {...props}
        className={cx("group flex flex-col gap-3.5 md:gap-5 print:break-inside-avoid", className)}
      >
        <Link href={card.href} tabIndex={-1} aria-hidden="true" className="block">
          <Picture
            picture={card.hero}
            strokeWidth={0.7}
            eager
            className="h-[380px] md:h-[720px] print:h-auto print:aspect-[1280/720]"
          />
        </Link>
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between md:gap-10 md:pt-3">
          <div className="flex min-w-0 flex-col gap-1 md:gap-2">
            <Heading className="font-serif text-30 leading-[1.05] md:text-60 md:leading-none">
              <Link
                href={card.href}
                className="touch-target transition-colors group-has-[a:hover]:text-indigo"
              >
                {card.title}
              </Link>
            </Heading>
            {card.description && (
              <p className="text-14 leading-[1.3] text-ink-2 md:text-16">{card.description}</p>
            )}
          </div>
          {card.verified && (
            <p className="inline-flex shrink-0 items-center gap-2 text-14 leading-[1.3] font-semibold text-indigo">
              <Check size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
              Process verified by faculty
            </p>
          )}
        </div>
      </article>
    );
  }

  return (
    <article {...props} className={cx("print:break-inside-avoid", className)}>
      <Link href={card.href} className="group flex flex-col gap-2.5 text-ink">
        <Picture
          picture={{ ...card.hero, alt: null }}
          className="h-[260px] md:h-auto md:aspect-[411/320]"
        />
        <Heading className="text-16 leading-[1.3] font-semibold transition-colors group-hover:text-indigo">
          {card.title}
        </Heading>
        {card.description && <p className="text-14 leading-[1.3] text-ink-2">{card.description}</p>}
      </Link>
    </article>
  );
}

import Link from "next/link";
import { isValidElement, useId, type ComponentPropsWithoutRef, type ReactNode, type Ref } from "react";
import { cx } from "@/lib/cx";

/** A text link in the panel header, like "Open Workbench" on Today (Studio.dc.html:37). */
export interface PanelLink {
  label: string;
  href: string;
}

export interface PanelProps extends Omit<ComponentPropsWithoutRef<"section">, "title"> {
  /**
   * Root element. A section or article with a title is named by it (aria-labelledby), so
   * it shows up as a region. Use "div" for a panel that is only a box. Default "section".
   */
  as?: "section" | "div" | "article";
  /** Heading at the top left, sans 600. Leave it out for a panel without a header. */
  title?: ReactNode;
  /** Element for the title, so the page outline has no gaps. Default "h2". */
  headingLevel?: "h2" | "h3" | "h4";
  /**
   * 18 on Today and the Workbench (Studio.dc.html:36), 17 on Front Row (FrontRow.dc.html:51),
   * 16 on the padding-18 Workbench side panels (Workbench.dc.html:83, :89, :94). Default 18.
   */
  titleSize?: 16 | 17 | 18;
  /**
   * Classes appended to the header row (the title and action), for spacing that belongs to
   * the header alone. "Coming up" has a 4px gap between rows but 10px under its header
   * (Studio.dc.html:103-104), so it passes gap={4} and headerClassName="pb-2.5".
   */
  headerClassName?: string;
  /**
   * Right side of the header, on the title's baseline. A `{ label, href }` renders the
   * accent link the mockups draw in indigo ("Open Workbench", pale indigo "See analytics" on night);
   * any other node is placed as is, such as a mono count ("412 views", FrontRow.dc.html:52).
   */
  action?: PanelLink | ReactNode;
  /**
   * Content pinned to the bottom under a 1px line divider, such as "This week" in the
   * Front Row panel (Studio.dc.html:65) or Someday and Opportunities (Studio.dc.html:90).
   */
  footer?: ReactNode;
  /** Inner padding in px: 22 on Today and the Workbench, 20 on Front Row, 18 on Workbench side panels. Default 22. */
  padding?: 18 | 20 | 22;
  /** Space between the header, each child and the footer, in px. Default 16. */
  gap?: 4 | 8 | 10 | 12 | 14 | 16;
  /** "night" is the DarkPanel surface. Screens use DarkPanel rather than setting this. Default "card". */
  tone?: "card" | "night";
  ref?: Ref<HTMLElement>;
}

const PADDING = { 18: "p-4.5", 20: "p-5", 22: "p-5.5" } as const;
const GAP = { 4: "gap-1", 8: "gap-2", 10: "gap-2.5", 12: "gap-3", 14: "gap-3.5", 16: "gap-4" } as const;
const TITLE_SIZE = { 16: "text-16", 17: "text-17", 18: "text-18" } as const;

function isPanelLink(action: PanelLink | ReactNode): action is PanelLink {
  return typeof action === "object" && action !== null && !isValidElement(action) && "href" in action;
}

/**
 * A square card-colored box with a 1px line border that holds one job on a Studio screen
 * ("On the workbench", "Coming up", Studio.dc.html:34). Header, children and footer are
 * stacked with `gap`; the footer sits at the bottom when the panel is stretched in a row.
 */
export function Panel({
  as = "section",
  title,
  headingLevel: Heading = "h2",
  titleSize = 18,
  headerClassName,
  action,
  footer,
  padding = 22,
  gap = 16,
  tone = "card",
  className,
  children,
  ref,
  ...rest
}: PanelProps) {
  const headingId = useId();
  // All three roots take the same attributes; the cast keeps one JSX branch.
  const Root = as as "section";
  const named = Boolean(title) && as !== "div" && !rest["aria-label"];
  const night = tone === "night";

  const actionNode = isPanelLink(action) ? (
    <Link
      href={action.href}
      className={cx(
        "touch-target shrink-0 whitespace-nowrap text-14 font-semibold transition-colors",
        // On night the mockup's link is a pale indigo (#BFC6F5, Studio.dc.html:63), which is
        // indigo-hover there (#BAC2F6). No lighter shade is left for hover, so hover
        // underlines it. On the card the link is the Studio accent (indigo until a project is
        // active, then the project's color, docs/DESIGN_SYSTEM.md) and darkens on hover.
        night ? "text-indigo-hover hover:underline" : "text-accent hover:text-accent-hover",
      )}
    >
      {action.label}
    </Link>
  ) : (
    action
  );

  // Without an action the heading is the whole header row, so it takes headerClassName.
  const heading = title ? (
    <Heading
      id={headingId}
      className={cx(
        "leading-[1.3] font-semibold",
        TITLE_SIZE[titleSize],
        actionNode ? null : headerClassName,
      )}
    >
      {title}
    </Heading>
  ) : null;

  // A long title wraps under 390px while the action keeps its line, on the title's baseline.
  const header = actionNode ? (
    <div
      className={cx(
        "flex items-baseline gap-4",
        heading ? "justify-between" : "justify-end",
        headerClassName,
      )}
    >
      {heading}
      {actionNode}
    </div>
  ) : (
    heading
  );

  return (
    <Root
      {...rest}
      ref={ref}
      aria-labelledby={rest["aria-labelledby"] ?? (named ? headingId : undefined)}
      {...(night ? { "data-surface": "dark" } : null)}
      className={cx(
        "flex flex-col text-ink",
        night ? "bg-night" : "border border-line bg-card",
        PADDING[padding],
        GAP[gap],
        className,
      )}
    >
      {header}
      {children}
      {/* Divider gaps as drawn: 16 on the card (Studio.dc.html:90), 14 on night (:65). */}
      {footer ? (
        <div className={cx("mt-auto border-t border-line", night ? "pt-3.5" : "pt-4")}>{footer}</div>
      ) : null}
    </Root>
  );
}

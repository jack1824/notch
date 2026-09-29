import type { ComponentProps, ReactNode } from "react";
import { GarmentFlat } from "@/components/ui/GarmentPlaceholder";
import { cx } from "@/lib/cx";

// "Tools that do the boring parts" (Main.dc.html:158-217; docs/SCREENS.md, Homepage 6): a
// full-bleed paper-2 band with the split section header and six tool cards, each led by a
// small drawing of what the tool makes. The cards are not links: the tools live in the
// Studio. The drawings are decorative (the title and text say what each tool does).
// Illustration colors are the mockup's student colors, set inline; white borders on the
// motion-ad drawing are inline rgba for the same reason (no white token by design).

const VISUAL = "h-[180px]";

/** Portfolio generator: a spread, 2:1, with a stacked column (Main.dc.html:163-166). */
function PortfolioVisual() {
  return (
    <div className={cx(VISUAL, "flex gap-2")}>
      <div className="flex-2" style={{ backgroundColor: "#8E3328" }} />
      <div className="flex flex-1 flex-col gap-2">
        <div className="flex-1" style={{ backgroundColor: "#D8B08C" }} />
        <div className="flex-1 bg-night" />
      </div>
    </div>
  );
}

/**
 * 3D motion ads: three skewed layers on night (Main.dc.html:172-176). The mockup places them
 * at 90, 120 and 150px in a 371px wide box; the group is anchored to the center here, so it
 * lands on those positions at 1440 and stays centered in narrower cards.
 */
function MotionVisual() {
  const layer = "absolute h-[140px] w-[110px] -skew-y-6";
  return (
    <div className={cx(VISUAL, "relative overflow-hidden bg-night")}>
      <div className="absolute inset-y-0 left-[calc(50%-96px)] w-[170px]">
        <div className={cx(layer, "top-[30px] left-0 bg-indigo")} />
        <div
          className={cx(layer, "top-[22px] left-[30px] border")}
          style={{ borderColor: "rgb(255 255 255 / 0.6)" }}
        />
        <div
          className={cx(layer, "top-[14px] left-[60px] border border-dashed")}
          style={{ borderColor: "rgb(255 255 255 / 0.35)" }}
        />
      </div>
    </div>
  );
}

// The mockup source writes two spaces after the code; HTML collapses them, and the approved
// render shows one, so one it is.
const SPEC_LINES = ["A Chest 104", "B Length 72", "C Sleeve 61", "D Hem 102"];

/** Tech pack builder: a jacket flat on pattern paper with its measure codes (:180-183). */
function TechPackVisual() {
  return (
    <div
      className={cx(
        VISUAL,
        "flex items-center justify-center gap-5 border border-line pattern-dots",
      )}
    >
      {/* The mockup's tool-card jacket draws the center front only, no lapels. */}
      <GarmentFlat garment="jacket" detail={false} strokeWidth={1.2} className="h-[126px] w-[90px]">
        <path d="M50 20 L50 130" />
      </GarmentFlat>
      <div className="font-mono text-11 leading-[1.9] whitespace-nowrap text-indigo">
        {SPEC_LINES.map((line) => (
          <div key={line}>{line}</div>
        ))}
      </div>
    </div>
  );
}

/** Reel generator: three frames, bottom-aligned (Main.dc.html:189-192). */
function ReelVisual() {
  const frames = [
    { color: "#2F3B2C", height: "h-[178px]" },
    { color: "#8E3328", height: "h-[150px]" },
    { color: "#C9A227", height: "h-[120px]" },
  ];
  return (
    <div className={cx(VISUAL, "flex items-end gap-2")}>
      {frames.map((frame) => (
        <div
          key={frame.color}
          className={cx("w-[100px] min-w-0", frame.height)}
          style={{ backgroundColor: frame.color }}
        />
      ))}
    </div>
  );
}

const BOARD_COLORS = ["#B7A58A", "#3D4F6B", "#8E3328", "#D9D2C2", "#5E6B4E", "#C9A227"];

/** Mood boards: a named palette, three by two (Main.dc.html:198-201). */
function MoodBoardVisual() {
  return (
    <div className={cx(VISUAL, "grid grid-cols-3 gap-2")}>
      {BOARD_COLORS.map((color) => (
        <div key={color} style={{ backgroundColor: color }} />
      ))}
    </div>
  );
}

// Four croquis, path data copied from Main.dc.html:208-211 (viewBox 0 0 40 120).
const FIGURES = [
  "M20 16 L20 60 M10 26 L30 26 L34 70 L6 70 Z M14 70 L12 118 M26 70 L28 118",
  "M12 22 L28 22 L32 116 L8 116 Z",
  "M10 22 L30 22 L30 64 L10 64 Z M12 64 L10 118 M28 64 L30 118",
  "M12 22 L28 22 L36 90 L4 90 Z M14 90 L14 118 M26 90 L26 118",
];

/** Collection line-ups: four figures on a baseline (Main.dc.html:207-212). */
function LineUpVisual() {
  return (
    <div className={cx(VISUAL, "flex items-end justify-around border-b border-ink")}>
      {FIGURES.map((path) => (
        <svg
          key={path}
          viewBox="0 0 40 120"
          width="36"
          height="170"
          fill="none"
          strokeWidth="1.2"
          className="stroke-ink"
          aria-hidden="true"
        >
          <circle cx="20" cy="10" r="6" />
          <path d={path} />
        </svg>
      ))}
    </div>
  );
}

const TOOLS: { title: string; body: string; visual: ReactNode }[] = [
  {
    title: "Portfolio generator",
    body: "Photos in, editorial portfolio and PDF out. Eight templates made for fashion.",
    visual: <PortfolioVisual />,
  },
  {
    title: "3D motion ads",
    body: "One garment photo becomes a moving 3D Reel. No 3D skills needed.",
    visual: <MotionVisual />,
  },
  {
    title: "Tech pack builder",
    body: "Flats, measurements and bill of materials, exported the way factories expect.",
    visual: <TechPackVisual />,
  },
  {
    title: "Reel generator",
    body: "Lookbook photos plus a style become a ready-to-post Reel.",
    visual: <ReelVisual />,
  },
  {
    title: "Mood boards",
    body: "Drop references in, get a board with a named palette and fabric notes.",
    visual: <MoodBoardVisual />,
  },
  {
    title: "Collection line-ups",
    body: "Illustrations aligned, scaled and labelled in seconds.",
    visual: <LineUpVisual />,
  },
];

export type ToolsGridProps = Omit<ComponentProps<"section">, "children">;

export function ToolsGrid({ className, ...props }: ToolsGridProps) {
  return (
    <section
      id="tools"
      aria-labelledby="tools-title"
      {...props}
      className={cx("bg-paper-2", className)}
    >
      <div className="mx-auto flex max-w-[1440px] flex-col gap-10 px-5 py-16 md:px-16 md:pt-22 md:pb-24">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
          <h2 id="tools-title" className="max-w-[700px] font-serif text-40 md:text-64">
            Tools that do the boring parts
          </h2>
          <p className="max-w-[380px] text-17 text-ink-2">
            Free, fashion-specific, and connected. Whatever you make lands in your Studio.
          </p>
        </div>

        <ul className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {TOOLS.map((tool) => (
            <li key={tool.title} className="flex flex-col gap-3 border border-line bg-card p-6">
              <div aria-hidden="true">{tool.visual}</div>
              <h3 className="text-20 leading-[normal] font-semibold">{tool.title}</h3>
              <p className="text-15 leading-[1.5] text-ink-2">{tool.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

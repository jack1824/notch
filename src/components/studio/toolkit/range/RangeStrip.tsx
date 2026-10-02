"use client";

import { TriangleAlert } from "lucide-react";
import { useRef } from "react";
import { contrastRatio } from "@/lib/color";
import { cx } from "@/lib/cx";
import { DURATION, MOTION_QUERIES, gsap, useGSAP } from "@/lib/gsap";
import type { RangeFlag } from "@/lib/range/checks";
import { STRIP_SEPARATOR, colorLine, lengthLine, piecesLine, type RangeSummary } from "@/lib/range/summary";
import { GARMENT_SLOTS, SLOT_LABELS } from "@/lib/range/types";

// The summary strip under the grid (RangePlanner.dc.html:55-59): lengths, the color spread as a
// bar and its shares, and the pieces, each with the warnings the engine flags under it
// (stripFlags in src/lib/range/checks.ts). Every number is counted from the looks
// (summarizeRange); a flag says its finding in words and carries the warning icon, so color is
// never the only signal.
//
// The page's one orchestrated moment: on first load the color bar's segments draw in from the
// left, in turn (transform only, the Notch ease). With reduced motion the bar is simply there;
// data-draw-in keeps it from showing finished before the animation starts.

export interface RangeStripProps {
  summary: RangeSummary;
  flags: Record<"lengths" | "colors" | "pieces", RangeFlag[]>;
  className?: string;
}

const CARD = "#F7F7F4";

export function RangeStrip({ summary, flags, className }: RangeStripProps) {
  const barRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const bar = barRef.current;
      if (!bar) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES, (context) => {
        if (context.conditions?.reduceMotion) return;
        // With no colors yet there is nothing to draw: the bar simply shows when one is picked.
        if (bar.children.length > 0) {
          gsap.from(bar.children, {
            scaleX: 0,
            transformOrigin: "left center",
            duration: DURATION.slow,
            stagger: 0.08,
            clearProps: "transform",
          });
        }
        gsap.set(bar, { visibility: "visible" });
      });
      return () => mm.revert();
    },
    { scope: barRef },
  );

  const lengths = lengthLine(summary);
  const colors = colorLine(summary);
  const slots = GARMENT_SLOTS.map((slot) => `${SLOT_LABELS[slot]} ${summary.slots[slot].count}`).join(STRIP_SEPARATOR);

  return (
    <section
      aria-label="Range summary"
      className={cx("flex flex-col gap-5 border-t border-line pt-3.5 md:flex-row md:gap-4", className)}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <h2 className="text-13 font-semibold">Lengths</h2>
        {lengths ? (
          <p className="font-mono text-12 whitespace-pre-wrap">{lengths}</p>
        ) : (
          <p className="text-13 text-ink-2">No lengths set yet</p>
        )}
        <Flags flags={flags.lengths} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <h2 className="text-13 font-semibold">Colors</h2>
        {/* Rendered even when empty, so the draw-in runs once on load, not on the first color. */}
        <div ref={barRef} data-draw-in="" aria-hidden="true" className={cx("flex h-4", summary.colors.length === 0 && "hidden")}>
          {summary.colors.map(({ color, percent }) => (
            <span
              key={color.hex}
              className={cx("block h-full", contrastRatio(color.hex, CARD) < 1.4 && "border border-line")}
              style={{ width: `${percent}%`, backgroundColor: color.hex }}
            />
          ))}
        </div>
        {colors ? (
          <p className="font-mono text-11 whitespace-pre-wrap text-ink-2">{colors}</p>
        ) : (
          <p className="text-13 text-ink-2">No colors picked yet</p>
        )}
        <Flags flags={flags.colors} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <h2 className="text-13 font-semibold">Pieces</h2>
        <p className="font-mono text-12">{piecesLine(summary)}</p>
        <p className="font-mono text-11 whitespace-pre-wrap text-ink-2">{slots}</p>
        <Flags flags={flags.pieces} />
      </div>
    </section>
  );
}

function Flags({ flags }: { flags: RangeFlag[] }) {
  if (flags.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1">
      {flags.map((flag) => (
        <li key={flag.id} className="flex items-start gap-1.5 text-12 leading-[1.4] font-semibold text-warning-ink">
          <TriangleAlert size={14} strokeWidth={1.75} aria-hidden className="mt-px shrink-0 text-warning" />
          <span>
            <span className="sr-only">Warning: </span>
            {flag.message}
          </span>
        </li>
      ))}
    </ul>
  );
}

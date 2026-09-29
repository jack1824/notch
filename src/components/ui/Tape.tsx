import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

// The measuring-tape progress bar (docs/DESIGN_SYSTEM.md, Atelier motifs). Tape yellow is
// for progress and measurement only, and this is its main use.
//
// sm: Studio.dc.html:17 and :44-46, a 10px track with a 1px line border and ink ticks every
//     8px at full height (Today project rows).
// lg: Workbench.dc.html:18 and :35-37, a 30px track with a 1px ink border, minor ticks
//     every 10px at 40% height and major ticks every 50px at 70%, hanging from the top
//     (Workbench stage track).
//
// The mockups have no box-sizing reset, so those heights are content-box: the border sits
// outside them and the tape itself is the full 10px or 30px (12px and 32px overall).
// box-content keeps that, so the fill and the tick heights match the mockups.
//
// Ticks use --night, the ink value that never flips: the tape stays yellow in every theme,
// so its ticks must stay dark on it. Built from spans so a Tape can sit inside a button or
// link (the Today rows are buttons).
//
// The fill is revealed with transforms only: a clipping window slides in from the left
// while the tape inside it slides the other way, so the tape and its ticks stay pinned to
// the track. A change of value then moves on transform alone.
//
// In forced colors (Windows high contrast) the browser drops background colors and
// gradients, which would erase the progress. The yellow fill is the content, as a color
// dot or a swatch is, so it opts out with forced-color-adjust-none and keeps its yellow and
// ticks. The track and its border still take the system colors around it.

const TRACK = {
  sm: "box-content h-[10px] border-line",
  lg: "box-content h-[30px] border-ink",
} as const;

const TICKS = {
  sm: "bg-[image:repeating-linear-gradient(90deg,color-mix(in_srgb,var(--night)_45%,transparent)_0_1px,transparent_1px_8px)]",
  lg: "bg-[image:repeating-linear-gradient(90deg,color-mix(in_srgb,var(--night)_50%,transparent)_0_1px,transparent_1px_10px),repeating-linear-gradient(90deg,color-mix(in_srgb,var(--night)_80%,transparent)_0_1px,transparent_1px_50px)] bg-size-[100%_40%,100%_70%] bg-top bg-no-repeat",
} as const;

export interface TapeProps
  extends Omit<ComponentProps<"span">, "children" | "role" | "aria-label"> {
  /** Progress from 0 to 1. Values outside are clamped. */
  value: number;
  size?: "sm" | "lg";
  /** What is measured, read by screen readers ("Monsoon, reworked in khadi progress"). */
  label: string;
}

export function Tape({ value, size = "sm", label, className, ...rest }: TapeProps) {
  const progress = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  const hidden = Number(((1 - progress) * 100).toFixed(2));

  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      className={cx("relative block overflow-hidden border bg-paper-2", TRACK[size], className)}
      {...rest}
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 block overflow-hidden transition-transform"
        style={{ transform: `translateX(-${hidden}%)` }}
      >
        <span
          className={cx(
            "absolute inset-0 block bg-tape transition-transform forced-color-adjust-none",
            TICKS[size],
          )}
          style={{ transform: `translateX(${hidden}%)` }}
        />
      </span>
    </span>
  );
}

import type { ComponentProps, ReactNode } from "react";
import { cx } from "@/lib/cx";

// The annotation label on garments and flats (docs/DESIGN_SYSTEM.md, Atelier motifs):
// mono 12px indigo text on a chip of the surface color, padding 2px 6px, with an optional
// 1px indigo leader line and a 7px indigo dot (Main.dc.html:61-75, TechPack.dc.html:53-55).
//
// The leader points at the garment from either side:
//   side "end"   [label][line][dot]  a label left of the garment (Main.dc.html:61-65)
//   side "start" [dot][line][label]  a label right of the garment (Main.dc.html:66-70)
//
// The chip hides the pattern-paper dots behind the text, so its fill should match the
// surface: paper by default (the homepage hero), canvas on dotted work areas, card on
// panels. Animation hooks: data-spec-label on the text, data-leader-line on the line (its
// value is the side, and its transform origin is already the garment side, so a scaleX
// from 0 grows outward from the garment) and data-leader-dot on the dot.

const SURFACE = {
  paper: "bg-paper",
  canvas: "bg-canvas",
  card: "bg-card",
} as const;

export interface SpecLabelLeader {
  /** Line length. A number is px; a string is any CSS length ("clamp(24px, 20cqw, 170px)"). */
  length: number | string;
  /** "end": the leader follows the label. "start": it comes before the label. */
  side: "end" | "start";
}

export interface SpecLabelProps extends Omit<ComponentProps<"span">, "children"> {
  /** The spec text, sentence case ("Khadi, 60s count"). */
  children: ReactNode;
  leader?: SpecLabelLeader;
  /** The surface the label sits on; the chip takes its color. */
  surface?: keyof typeof SURFACE;
}

export function SpecLabel({
  children,
  leader,
  surface = "paper",
  className,
  ...rest
}: SpecLabelProps) {
  const labelClass = cx("px-1.5 py-0.5 font-mono text-12 text-indigo", SURFACE[surface]);

  if (!leader) {
    return (
      <span data-spec-label="" className={cx("inline-block", labelClass, className)} {...rest}>
        {children}
      </span>
    );
  }

  const label = (
    <span data-spec-label="" className={labelClass}>
      {children}
    </span>
  );
  const line = (
    <span
      aria-hidden="true"
      data-leader-line={leader.side}
      className={cx(
        "block h-px shrink-0 bg-indigo",
        leader.side === "end" ? "origin-right" : "origin-left",
      )}
      style={{ width: leader.length }}
    />
  );
  const dot = (
    <span
      aria-hidden="true"
      data-leader-dot=""
      className="block size-[7px] shrink-0 rounded-full bg-indigo"
    />
  );

  return (
    <span
      data-leader-side={leader.side}
      className={cx("inline-flex items-center gap-2", className)}
      {...rest}
    >
      {leader.side === "end" ? (
        <>
          {label}
          {line}
          {dot}
        </>
      ) : (
        <>
          {dot}
          {line}
          {label}
        </>
      )}
    </span>
  );
}

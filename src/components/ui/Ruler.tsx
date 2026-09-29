import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

// The ruler section divider (Main.dc.html:21 and :88; docs/DESIGN_SYSTEM.md, Atelier
// motifs): minor ticks every 12px, 6px tall, and major ticks every 60px, 14px tall, rising
// from the bottom edge, in ink at 50% opacity. Ink follows the surface, so the ruler reads
// on a dark band too. Decorative. For the one-time draw-in, use RulerDrawIn.

export type RulerProps = Omit<ComponentProps<"div">, "children">;

export function Ruler({ className, ...rest }: RulerProps) {
  return (
    <div
      aria-hidden="true"
      className={cx(
        "h-[14px] bg-[image:repeating-linear-gradient(90deg,var(--ink)_0_1px,transparent_1px_12px),repeating-linear-gradient(90deg,var(--ink)_0_1px,transparent_1px_60px)] bg-size-[100%_6px,100%_14px] bg-bottom bg-no-repeat opacity-50",
        className,
      )}
      {...rest}
    />
  );
}

import type { GarmentSlot } from "@/lib/range/types";
import { cx } from "@/lib/cx";

// The small garment flat a range cell draws until it has a sketch (RangePlanner.dc.html:44,
// the paths in its script, lines 82-88): one outline per slot, filled with the piece's palette
// color, stroked in ink. Decorative: the cell's name says what it is.

const PATHS: Record<GarmentSlot, string> = {
  top: "M30 14 L50 22 L70 14 L88 28 L80 50 L72 44 L72 112 L28 112 L28 44 L20 50 L12 28 Z",
  bottom: "M28 8 L72 8 L78 132 L56 132 L50 44 L44 132 L22 132 Z",
  dress: "M38 8 Q50 16 62 8 L74 14 L84 40 L74 44 L68 32 L70 58 L88 132 L12 132 L30 58 L32 32 L26 44 L16 40 L26 14 Z",
  outerwear: "M36 10 L50 20 L64 10 L82 18 L90 92 L76 94 L72 52 L72 130 L28 130 L28 52 L24 94 L10 92 L18 18 Z",
  accessory: "M24 50 L76 50 L80 120 L20 120 Z M38 50 Q38 26 50 26 Q62 26 62 50",
};

export interface SlotFlatProps {
  slot: GarmentSlot;
  /** The piece's color; none draws the outline on the card. */
  color: string | null;
  /** Its size; the mockup's 34 x 48 when left out. */
  className?: string;
}

export function SlotFlat({ slot, color, className }: SlotFlatProps) {
  return (
    <svg viewBox="0 0 100 140" aria-hidden="true" className={cx("shrink-0 text-ink", className ?? "h-12 w-[34px]")}>
      <path
        d={PATHS[slot]}
        fill={color ?? "none"}
        stroke="currentColor"
        strokeWidth={1}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

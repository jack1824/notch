"use client";

import { useDraggable } from "@dnd-kit/core";
import { SwatchCard } from "@/components/ui/SwatchCard";
import type { PaletteColor } from "@/lib/types";
import { PALETTE_CARD } from "./model";

// The "Palette, auto-extracted" card on the cutting table (Swatchbook.dc.html:67): not an
// item but a view of the book's main colors. It moves like the other cards and is never
// selected; it has no drag data, so the sidebar offers no projects to drop it on.

/**
 * Four stripes in the book's main colors (Swatchbook.dc.html:67), named for screen readers as
 * one picture and, on hover, stripe by stripe, so the colors are never told apart by hue alone.
 */
export function PaletteStripes({ colors }: { colors: readonly PaletteColor[] }) {
  return (
    <span role="img" aria-label={`Palette: ${colors.map((color) => color.name).join(", ")}`} className="flex size-full">
      {colors.map((color) => (
        <span
          key={color.hex}
          title={color.name}
          className="flex-1 forced-color-adjust-none"
          style={{ backgroundColor: color.hex }}
        />
      ))}
    </span>
  );
}

export interface PaletteCardProps {
  colors: readonly PaletteColor[];
  x: number;
  y: number;
  zIndex?: number;
}

/** The "Palette, auto-extracted" card: moves on the table like the others, never selected. */
export function PaletteCard({ colors, x, y, zIndex }: PaletteCardProps) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: PALETTE_CARD.id });
  return (
    <SwatchCard
      ref={setNodeRef}
      data-flip-id={PALETTE_CARD.id}
      placement="table"
      x={x}
      y={y}
      caption="Palette, auto-extracted"
      imageWidth={PALETTE_CARD.width}
      imageHeight={PALETTE_CARD.height}
      {...listeners}
      className="cursor-grab touch-none"
      style={{ zIndex, opacity: isDragging ? 0.4 : undefined }}
    >
      <PaletteStripes colors={colors} />
    </SwatchCard>
  );
}

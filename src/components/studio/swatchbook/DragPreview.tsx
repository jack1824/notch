"use client";

import type { ReactNode } from "react";
import { NoteCard, SwatchCard, type SwatchPlacement } from "@/components/ui/SwatchCard";
import type { PaletteColor } from "@/lib/types";
import { cardCaption, PALETTE_CARD, type BookItem } from "./model";
import { PaletteStripes } from "./PaletteCard";
import { CardContent } from "./SwatchItemCard";

export interface DragPreviewProps {
  item: BookItem | null;
  /** The palette card's colors, when that is what is being dragged. */
  palette: readonly PaletteColor[] | null;
  placement: SwatchPlacement;
  /** The table's zoom scale, so the preview is the size of the card it lifts. */
  scale: number;
  selected: boolean;
}

/**
 * What follows the pointer while dragging (the DragOverlay's content): the card, unrotated,
 * with the card shadow, so it can leave the table for the sidebar.
 */
export function DragPreview({ item, palette, placement, scale, selected }: DragPreviewProps) {
  let card: ReactNode = null;
  if (palette) {
    card = (
      <SwatchCard
        placement="table"
        x={0}
        y={0}
        caption="Palette, auto-extracted"
        imageWidth={PALETTE_CARD.width}
        imageHeight={PALETTE_CARD.height}
      >
        <PaletteStripes colors={palette} />
      </SwatchCard>
    );
  } else if (item?.kind === "note") {
    card = (
      <NoteCard placement={placement} x={0} y={0} selected={selected} className="shadow-card">
        {item.note}
      </NoteCard>
    );
  } else if (item) {
    card = (
      <SwatchCard
        placement={placement}
        x={0}
        y={0}
        selected={selected}
        caption={cardCaption(item)}
        color={item.color ?? undefined}
        image={item.imageSrc ? { src: item.imageSrc, alt: "" } : undefined}
        imageWidth={item.tableWidth}
        imageHeight={item.tableHeight}
        // The table already gives SwatchCard its shadow.
        className={placement === "grid" ? "shadow-card" : undefined}
      >
        <CardContent item={item} />
      </SwatchCard>
    );
  }
  if (!card) return null;
  // The root fills the overlay, which dnd-kit sizes to the card being lifted: it measures
  // this element for collisions with the sidebar's projects, so it must never be empty (a
  // table card inside is absolutely positioned and would give it no height).
  return (
    <div className="relative size-full cursor-grabbing">
      {placement === "grid" && !palette ? (
        card
      ) : (
        <div style={{ transform: `scale(${scale})`, transformOrigin: "0 0" }}>{card}</div>
      )}
    </div>
  );
}

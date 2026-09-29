"use client";

import type { KeyboardEvent, ReactNode } from "react";
import type { BookItem } from "./model";
import { SwatchItemCard } from "./SwatchItemCard";

// The grid view: a masonry of the same cards, newest first, flat (no shadow, no tilt). Two
// columns on phones, three from md, four from xl; 16px between columns and between cards.
// Cards drag onto a sidebar project the same way as on the table; the grid has no order of
// its own to rearrange.

export interface SwatchGridProps {
  items: readonly BookItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCardKeyDown: (event: KeyboardEvent<HTMLElement>, item: BookItem) => void;
  register: (id: string, node: HTMLElement | null) => void;
  /** Shown instead of the cards when none match the filters. */
  children?: ReactNode;
}

export function SwatchGrid({ items, selectedId, onSelect, onCardKeyDown, register, children }: SwatchGridProps) {
  return (
    <div
      role="region"
      aria-label="Saved items"
      // From lg the grid scrolls inside the full-height page; the bottom padding keeps the
      // last cards clear of the floating capture button.
      className="px-4 pt-4 pb-4 md:px-7 md:pt-5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pb-24"
    >
      {items.length > 0 ? (
        <div className="columns-2 gap-4 md:columns-3 xl:columns-4">
          {items.map((item) => (
            <SwatchItemCard
              key={item.id}
              item={item}
              placement="grid"
              selected={selectedId === item.id}
              onSelect={onSelect}
              onKeyDown={onCardKeyDown}
              register={register}
            />
          ))}
        </div>
      ) : null}
      {children}
    </div>
  );
}

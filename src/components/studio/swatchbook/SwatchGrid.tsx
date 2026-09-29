"use client";

import { Fragment, type KeyboardEvent, type ReactNode } from "react";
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
  /** Placed just after the selected card, in the tab order: the "Skip to details" button from xl. */
  afterSelected?: ReactNode;
  /** Shown instead of the cards when none match the filters. */
  children?: ReactNode;
}

export function SwatchGrid({
  items,
  selectedId,
  onSelect,
  onCardKeyDown,
  register,
  afterSelected,
  children,
}: SwatchGridProps) {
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
            <Fragment key={item.id}>
              <SwatchItemCard
                item={item}
                placement="grid"
                selected={selectedId === item.id}
                onSelect={onSelect}
                onKeyDown={onCardKeyDown}
                register={register}
              />
              {/* Takes no room: it floats over the top of the next card while it has focus. */}
              {afterSelected && selectedId === item.id ? (
                <div className="relative z-10 h-0">{afterSelected}</div>
              ) : null}
            </Fragment>
          ))}
        </div>
      ) : null}
      {children}
    </div>
  );
}

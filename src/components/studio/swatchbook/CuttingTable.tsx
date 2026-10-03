"use client";

import { useDroppable } from "@dnd-kit/core";
import { Minus, Plus } from "lucide-react";
import { Fragment, useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { TABLE_DROP_ID, tableDropData } from "@/components/studio/StudioDnd";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import type { PaletteColor } from "@/lib/types";
import {
  cardSize,
  nextZoom,
  PALETTE_CARD,
  paletteCardSize,
  readingOrder,
  tableExtent,
  tableScale,
  ZOOM_STEPS,
  type BookItem,
} from "./model";
import { PaletteCard } from "./PaletteCard";
import { SwatchItemCard } from "./SwatchItemCard";

// The cutting table (Swatchbook.dc.html:59-74): a dotted canvas the cards sit on at their own
// x, y and tilt. It pans (the canvas scrolls both ways, dots and all) and zooms from the
// bottom-left controls; the table layer is scaled from its top left corner, and the scroll
// area around it follows the scale. Cards are in reading order in the DOM, so Tab goes top
// to bottom, left to right, whatever order they were saved in.

export interface CuttingTableProps {
  items: readonly BookItem[];
  /** The "Palette, auto-extracted" card, or null when there is nothing to extract from. */
  palette: { colors: readonly PaletteColor[]; x: number; y: number } | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** A click on the bare table. */
  onBackgroundClick: () => void;
  onCardKeyDown: (event: KeyboardEvent<HTMLElement>, item: BookItem) => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  /** Stacking order: cards moved last sit on top. */
  front: Readonly<Record<string, number>>;
  register: (id: string, node: HTMLElement | null) => void;
  /**
   * Placed just after the selected card, in the tab order and under the card on the table:
   * the "Skip to details" button from xl.
   */
  afterSelected?: ReactNode;
  /** The detail column is open beside the table (from xl, while a card is selected). */
  detailOpen: boolean;
  /**
   * The student has an active project, so the sidebar offers drop targets while a card is
   * dragged (SidebarProjects). Without one the drag hint would point at nothing, so it hides.
   */
  canDropOnProjects: boolean;
  /** Shown over the table when no card matches the filters. */
  children?: ReactNode;
}

export function CuttingTable({
  items,
  palette,
  selectedId,
  onSelect,
  onBackgroundClick,
  onCardKeyDown,
  zoom,
  onZoomChange,
  front,
  register,
  afterSelected,
  detailOpen,
  canDropOnProjects,
  children,
}: CuttingTableProps) {
  const scale = tableScale(zoom);
  const ordered = readingOrder(items);
  const extent = tableExtent([
    ...items.map((item) => ({ x: item.x, y: item.y, ...cardSize(item) })),
    ...(palette ? [{ x: palette.x, y: palette.y, ...paletteCardSize() }] : []),
  ]);
  const minZoom = ZOOM_STEPS[0];
  const maxZoom = ZOOM_STEPS[ZOOM_STEPS.length - 1];

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    // A card, or the control that follows the selected one, is not the bare table.
    if (!(event.target as Element).closest("[data-flip-id], [data-after-selected]")) onBackgroundClick();
  }

  // Zooming keeps the point at the middle of the view where it is, as drawing tools do.
  const scrollerRef = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ x: number; y: number } | null>(null);
  // The visible table is where a dragged card may land; let go anywhere else (the detail
  // panel, the toolbar) and it goes back to where it was.
  const { setNodeRef: setDropRef } = useDroppable({ id: TABLE_DROP_ID, data: tableDropData() });
  function setScroller(node: HTMLDivElement | null) {
    scrollerRef.current = node;
    setDropRef(node);
  }

  function zoomBy(direction: 1 | -1) {
    const next = nextZoom(zoom, direction);
    if (next === zoom) return;
    const scroller = scrollerRef.current;
    if (scroller) {
      anchor.current = {
        x: (scroller.scrollLeft + scroller.clientWidth / 2) / scale,
        y: (scroller.scrollTop + scroller.clientHeight / 2) / scale,
      };
    }
    onZoomChange(next);
  }

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const point = anchor.current;
    anchor.current = null;
    if (!scroller || !point) return;
    scroller.scrollLeft = point.x * scale - scroller.clientWidth / 2;
    scroller.scrollTop = point.y * scale - scroller.clientHeight / 2;
  }, [scale]);

  return (
    <div
      role="region"
      aria-label="Cutting table"
      // Phones and tablets: a tall panel in the page. From lg the page fills the viewport and
      // the table takes the height that is left.
      className="relative h-[70dvh] min-h-[420px] lg:h-auto lg:min-h-0 lg:flex-1"
    >
      {/* The dots scroll with the cards (background-attachment: local), so the paper pans too.
          Scroll padding keeps a focused card's ring and check badge clear of the edge. */}
      <div
        ref={setScroller}
        onClick={handleClick}
        // scroll-pb-16 keeps a card focused near the bottom clear of the zoom controls.
        className="absolute inset-0 overflow-auto overscroll-contain bg-canvas bg-local pattern-dots scroll-p-3 scroll-pb-16"
      >
        <div className="relative" style={{ width: extent.width * scale, height: extent.height * scale }}>
          <div
            data-table-layer=""
            className="absolute top-0 left-0 origin-top-left"
            style={{ width: extent.width, height: extent.height, transform: `scale(${scale})` }}
          >
            {ordered.map((item) => (
              <Fragment key={item.id}>
                <SwatchItemCard
                  item={item}
                  placement="table"
                  selected={selectedId === item.id}
                  onSelect={onSelect}
                  onKeyDown={onCardKeyDown}
                  zIndex={front[item.id]}
                  register={register}
                />
                {afterSelected && selectedId === item.id ? (
                  <div
                    data-after-selected=""
                    className="absolute z-1000"
                    style={{ left: item.x, top: item.y + cardSize(item).height + 12 }}
                  >
                    {afterSelected}
                  </div>
                ) : null}
              </Fragment>
            ))}
            {palette ? (
              <PaletteCard colors={palette.colors} x={palette.x} y={palette.y} zIndex={front[PALETTE_CARD.id]} />
            ) : null}
          </div>
        </div>
      </div>

      {children}

      {/* Swatchbook.dc.html:68-72 */}
      <div className="absolute bottom-5 left-5 flex items-center gap-2">
        <Button
          variant="quiet"
          size="sm"
          icon={Minus}
          aria-label="Zoom out"
          aria-disabled={zoom <= minZoom}
          onClick={() => zoomBy(-1)}
        />
        <span
          aria-live="polite"
          className="inline-flex h-10 items-center rounded-full border border-line bg-card px-3.5 text-14 text-ink"
        >
          <span className="sr-only">Zoom </span>
          {zoom}%
        </span>
        <Button
          variant="quiet"
          size="sm"
          icon={Plus}
          aria-label="Zoom in"
          aria-disabled={zoom >= maxZoom}
          onClick={() => zoomBy(1)}
        />
      </div>

      {/* Swatchbook.dc.html:73. Only where the sidebar is. Without the detail column beside the
          table (below xl, or while no card is selected) the floating capture button sits over
          the table's corner, so the hint moves left of it. */}
      {/* A canvas-colored backing keeps it legible when a card slides under it. Only while
          the sidebar has a project to drop on (a new student has none yet). */}
      {canDropOnProjects ? (
        <p
          className={cx(
            "pointer-events-none absolute right-[180px] bottom-[22px] hidden bg-canvas px-2 py-0.5 text-13 text-ink-2 lg:block",
            detailOpen && "xl:right-3",
          )}
        >
          Drag any swatch onto a project in the sidebar
        </p>
      ) : null}
    </div>
  );
}

import type { SwatchItemView } from "@/lib/data/studio";
import { deltaE, tableCardSize, type ColorCluster } from "@/lib/swatchbook";
import type { Hex } from "@/lib/types";

// Pure helpers for the Swatchbook screen (docs/SCREENS.md §5, Swatchbook.dc.html): the text
// query, the ?color parameter, the cutting table's reading order, size and zoom. The rules
// every Studio save shares (settle, imageProblem) are in src/lib/saving.ts. No React here, so the rules
// can move to src/lib/swatchbook.ts (with tests) once M5 needs them on real items.

export type SwatchView = "grid" | "table";

/**
 * An item as the screen holds it: the data view, or a picture the student has just dropped
 * onto the page, shown from an object URL (imageSrc) until the saved item arrives with the
 * page's refreshed data. Such a picture has no tile color until then.
 */
export interface BookItem extends Omit<SwatchItemView, "color"> {
  color: Hex | null;
  /** A dropped picture whose upload has not answered yet: it has no saved id to act on. */
  saving?: boolean;
}

export function toBookItem(item: SwatchItemView): BookItem {
  return { ...item };
}

/** The card's name: its title, or the provenance caption when it has none. */
export function itemLabel(item: Pick<BookItem, "kind" | "title" | "caption" | "note">): string {
  if (item.kind === "note") return item.note ?? "Note";
  return item.title ?? item.caption;
}

/**
 * Tags for "Tagged automatically": not one of the item's own palette names, and not
 * "Someday", which the student chose (it stays a filter).
 */
export function autoTags(item: Pick<BookItem, "tags" | "palette">): string[] {
  const colorNames = new Set(item.palette.map((color) => color.name));
  return item.tags.filter((tag) => !colorNames.has(tag) && tag !== SOMEDAY_TAG);
}

/**
 * The ?q search: every word must appear in the title, caption, note, tags or palette names.
 * Case does not matter.
 */
export function matchesQuery(
  item: Pick<BookItem, "title" | "caption" | "note" | "tags" | "palette">,
  query: string,
): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = [item.title, item.caption, item.note, ...item.tags, ...item.palette.map((color) => color.name)]
    .filter(Boolean)
    .join("\n")
    .toLowerCase();
  return words.every((word) => text.includes(word));
}

/**
 * The filter cluster for ?color=8E3328 (hex without #, as Today's palette strip links it):
 * the cluster that holds that exact color, else the one with the nearest member.
 */
export function clusterForHex(clusters: readonly ColorCluster[], raw: string | undefined): ColorCluster | null {
  const value = raw?.trim().replace(/^#/, "") ?? "";
  if (!/^[0-9a-f]{6}$/i.test(value) || clusters.length === 0) return null;
  const hex = `#${value.toUpperCase()}`;
  const exact = clusters.find((cluster) => cluster.members.includes(hex));
  if (exact) return exact;
  let nearest = clusters[0];
  let best = Infinity;
  for (const cluster of clusters) {
    for (const member of cluster.members) {
      const distance = deltaE(member, hex);
      if (distance < best) {
        best = distance;
        nearest = cluster;
      }
    }
  }
  return nearest;
}

// ---------------------------------------------------------------------------------------
// Cutting table
// ---------------------------------------------------------------------------------------

/**
 * Zoom steps in percent. The table's coordinates are stored as they appear at the default
 * 86% (the mockup's readout, Swatchbook.dc.html:70, over cards drawn at their stored size),
 * so the default is the mockup to the pixel and the other steps scale from it.
 */
export const ZOOM_STEPS = [50, 60, 75, 86, 100, 125, 150] as const;
export const DEFAULT_ZOOM = 86;

/** The CSS scale of the table layer at a zoom percentage. */
export function tableScale(zoom: number): number {
  return zoom / DEFAULT_ZOOM;
}

export function nextZoom(zoom: number, direction: 1 | -1): number {
  const steps: readonly number[] = ZOOM_STEPS;
  if (direction > 0) return steps.find((step) => step > zoom) ?? zoom;
  return [...steps].reverse().find((step) => step < zoom) ?? zoom;
}

/** "Palette, auto-extracted" (Swatchbook.dc.html:67): not an item, a view of the book's colors. */
export const PALETTE_CARD = { id: "swatchbook-palette", x: 300, y: 530, width: 230, height: 120 } as const;

/** Card chrome around the image block: 8px padding and a 1px border each side. */
const CARD_SIDES = 18;
/** Padding, gap and one line of 11px caption under the block. */
const CARD_BELOW = 44;
/** Sticky notes: 190px text box, 14px padding, 1px border (NoteCard). */
const NOTE_WIDTH = 220;

/** The approximate footprint of a card on the table, for sizing the table and its scroll area. */
export function cardSize(item: Pick<BookItem, "kind" | "note" | "tableWidth" | "tableHeight">): {
  width: number;
  height: number;
} {
  if (item.kind === "note") {
    // About 26 characters to a 190px line of 14px text at 1.45.
    const lines = Math.max(1, Math.ceil((item.note?.length ?? 0) / 26));
    return { width: NOTE_WIDTH, height: 30 + lines * 20.3 };
  }
  return { width: item.tableWidth + CARD_SIDES, height: item.tableHeight + CARD_BELOW };
}

/** The palette card's footprint on the table. */
export function paletteCardSize(): { width: number; height: number } {
  return { width: PALETTE_CARD.width + CARD_SIDES, height: PALETTE_CARD.height + CARD_BELOW };
}

/** Room left around the cards so there is always table to drop on. */
const TABLE_MARGIN = 80;

/** The table layer's size: the furthest card edge plus a margin. */
export function tableExtent(boxes: readonly { x: number; y: number; width: number; height: number }[]): {
  width: number;
  height: number;
} {
  let width = 0;
  let height = 0;
  for (const box of boxes) {
    width = Math.max(width, box.x + box.width);
    height = Math.max(height, box.y + box.height);
  }
  return { width: width + TABLE_MARGIN, height: height + TABLE_MARGIN };
}

/** Cards whose tops sit within this many px of a row's first card read as one row. */
const ROW_BAND = 100;

/**
 * Keyboard and screen reader order on the table: top to bottom in loose rows, left to right
 * within a row, so Tab follows the way the table reads rather than the order of saving.
 */
export function readingOrder<T extends { x: number; y: number }>(cards: readonly T[]): T[] {
  const byTop = [...cards].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: T[][] = [];
  let rowTop = -Infinity;
  for (const card of byTop) {
    if (card.y >= rowTop + ROW_BAND) {
      rows.push([]);
      rowTop = card.y;
    }
    rows[rows.length - 1].push(card);
  }
  return rows.flatMap((row) => row.sort((a, b) => a.x - b.x));
}

/** Arrow key nudges on a selected table card, in table px. */
export const NUDGE = { step: 10, large: 40 } as const;

// ---------------------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------------------

/** "Someday" in "Add to project" and the capture sheet: a tag until Someday has its own page. */
export const SOMEDAY_TAG = "Someday";

/** uploadImage's size for an image whose size the browser could not read. */
const UNKNOWN_SIZE = { width: 1600, height: 2000 };

/**
 * The card's image block on the cutting table for an image of this pixel size, as the saved
 * item will have it, so a dropped picture keeps its size when the saved one replaces it.
 */
export function tableSize(width: number | undefined, height: number | undefined): {
  tableWidth: number;
  tableHeight: number;
} {
  const known = width && height ? { width, height } : UNKNOWN_SIZE;
  return tableCardSize(known.width, known.height);
}

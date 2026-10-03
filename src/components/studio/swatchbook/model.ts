import type { SwatchItemView } from "@/lib/data/studio";
import type { ItemUsage } from "@/lib/store/edits-delete";
import { STUDIO_TIME_ZONE } from "@/lib/dates";
import { deltaE, SOMEDAY_TAG, tableCardSize, type ColorCluster } from "@/lib/swatchbook";
import type { Hex } from "@/lib/types";

// Pure helpers for the Swatchbook screen (docs/SCREENS.md §5, Swatchbook.dc.html): the text
// query, the ?color parameter, the cutting table's reading order, size and zoom. The rules
// every Studio save shares (settle, imageProblem) are in src/lib/saving.ts. No React here, so the rules
// can move to src/lib/swatchbook.ts (with tests) once M5 needs them on real items.

export type SwatchView = "grid" | "table";

/**
 * The cookie that keeps the student's Grid / Cutting table choice on this browser, so a
 * reload or a later visit opens the view they chose. A cookie rather than localStorage: the
 * server reads it, so the first paint is already the chosen view (no switch after hydration).
 */
export const VIEW_COOKIE = "notch-swatchbook-view";
const VIEW_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** A view named in the address or the cookie, or undefined for anything else. */
export function parseView(value: string | null | undefined): SwatchView | undefined {
  return value === "grid" || value === "table" ? value : undefined;
}

/** The document.cookie assignment that remembers a chosen view for a year. */
export function viewCookie(view: SwatchView): string {
  return `${VIEW_COOKIE}=${view}; Path=/studio; Max-Age=${VIEW_COOKIE_MAX_AGE}; SameSite=Lax`;
}

/**
 * An item as the screen holds it: the data view, or a picture the student has just dropped
 * onto the page, shown from an object URL (imageSrc) until the saved item arrives with the
 * page's refreshed data. Such a picture has no tile color until then.
 */
export interface BookItem extends Omit<SwatchItemView, "color" | "label" | "cutoutSrc"> {
  color: Hex | null;
  /** Its name (SwatchItemView.label); a card made elsewhere without one is named by itemLabel. */
  label?: string;
  /** The background-removed copy, or none. */
  cutoutSrc?: string | null;
  /** A dropped picture whose upload has not answered yet: it has no saved id to act on. */
  saving?: boolean;
}

export function toBookItem(item: SwatchItemView): BookItem {
  return { ...item, ...roomForCaption(item) };
}

type Named = Pick<BookItem, "kind" | "title" | "caption" | "label" | "source">;

/**
 * The card's name: its title, else its label (an upload's file name, or "Picture, Oct 3"),
 * else the provenance caption. Never a bare "Upload". A note is named by its text.
 */
export function itemLabel(item: Named & Pick<BookItem, "note">): string {
  if (item.kind === "note") return item.note ?? "Note";
  return nameOf(item);
}

function nameOf(item: Named): string {
  const title = item.title?.trim();
  if (title) return title;
  if (item.label?.trim()) return item.label;
  return item.source === "upload" && item.caption === UPLOAD_CAPTION ? "Picture" : item.caption;
}

/** The detail panel and sheet title: the item's name; a note is "Note". */
export function detailTitle(item: Named): string {
  return item.kind === "note" ? "Note" : nameOf(item);
}

/** sourceCaption's word for an upload without a file name: a source, not a name. */
const UPLOAD_CAPTION = "Upload";

/**
 * The mono line under a card: where it came from. An upload without a file name says
 * "Uploaded" (its name, "Picture, Oct 3", is the card's label), never a bare "Upload".
 */
export function cardCaption(item: Pick<BookItem, "source" | "caption" | "savedFrom">): string {
  return item.source === "upload" && item.caption === UPLOAD_CAPTION ? item.savedFrom : item.caption;
}

/** Whether the item waits in Someday. */
export function isSomeday(item: Pick<BookItem, "tags">): boolean {
  return item.tags.includes(SOMEDAY_TAG);
}

/** The line under the title: where it came from; for a note, the day it was written. */
export function detailSource(item: Pick<BookItem, "kind" | "savedFrom" | "created_at">): string {
  if (item.kind !== "note") return item.savedFrom;
  const day = new Date(item.created_at).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: STUDIO_TIME_ZONE,
  });
  return `Written on ${day}`;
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
 * The ?q search: every word must appear in the title, caption, note, description of the
 * picture, site, tags or palette names. Case does not matter.
 */
export function matchesQuery(
  item: Pick<BookItem, "title" | "caption" | "note" | "tags" | "palette"> &
    Partial<Pick<BookItem, "altText" | "site">>,
  query: string,
): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = [
    item.title,
    item.caption,
    item.note,
    item.altText,
    item.site,
    ...item.tags,
    ...item.palette.map((color) => color.name),
  ]
    .filter(Boolean)
    .join("\n")
    .toLowerCase();
  return words.every((word) => text.includes(word));
}

/**
 * The chosen color filters as the refreshed data groups them. Each follows its group: the
 * one with its id, else the one that now holds its name (a save can put another name at the
 * head of the same group, which gives the group another id), else the one sharing most of its
 * names. A color the data no longer has is kept as it was, so the filter never changes under
 * the student. A group reached twice counts once.
 */
export function keepChosenColors(
  chosen: readonly ColorCluster[],
  clusters: readonly ColorCluster[],
): ColorCluster[] {
  const kept: ColorCluster[] = [];
  for (const color of chosen) {
    const now =
      clusters.find((cluster) => cluster.id === color.id) ??
      clusters.find((cluster) => cluster.names.includes(color.name)) ??
      mostShared(color, clusters) ??
      color;
    if (!kept.some((other) => other.id === now.id)) kept.push(now);
  }
  return kept;
}

/** The cluster sharing most color names with `color`, or null when none shares any. */
function mostShared(color: ColorCluster, clusters: readonly ColorCluster[]): ColorCluster | null {
  let best: ColorCluster | null = null;
  let most = 0;
  for (const cluster of clusters) {
    const shared = cluster.names.filter((name) => color.names.includes(name)).length;
    if (shared > most) {
      best = cluster;
      most = shared;
    }
  }
  return best;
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

/** Lives in src/lib/swatchbook.ts; still importable from here. */
export { SOMEDAY_TAG };

/** uploadImage's size for an image whose size the browser could not read. */
const UNKNOWN_SIZE = { width: 1600, height: 2000 };

/**
 * The narrowest image block on the table. At a sixth of its size a small picture (an icon, a
 * thumbnail, a crop) would make a card too narrow for its caption: "Website, example.org"
 * would break every few letters.
 */
const MIN_TABLE_WIDTH = 120;
/** The tallest image block on the table (TABLE_MAX in src/lib/swatchbook.ts). */
const MAX_TABLE_HEIGHT = 340;

/**
 * A card's image block widened to MIN_TABLE_WIDTH, keeping the picture's proportions up to
 * the tallest block (a very tall sliver is cropped to fit, as the block covers).
 */
export function roomForCaption({ tableWidth, tableHeight }: { tableWidth: number; tableHeight: number }): {
  tableWidth: number;
  tableHeight: number;
} {
  if (tableWidth <= 0 || tableWidth >= MIN_TABLE_WIDTH) return { tableWidth, tableHeight };
  const grow = MIN_TABLE_WIDTH / tableWidth;
  return { tableWidth: MIN_TABLE_WIDTH, tableHeight: Math.min(MAX_TABLE_HEIGHT, Math.round(tableHeight * grow)) };
}

/**
 * The card's image block on the cutting table for an image of this pixel size, as the saved
 * item will have it, so a dropped picture keeps its size when the saved one replaces it.
 */
export function tableSize(width: number | undefined, height: number | undefined): {
  tableWidth: number;
  tableHeight: number;
} {
  const known = width && height ? { width, height } : UNKNOWN_SIZE;
  return roomForCaption(tableCardSize(known.width, known.height));
}

// ---------------------------------------------------------------------------------------
// Deleting
// ---------------------------------------------------------------------------------------

/** "a, b and c". */
function joined(words: readonly string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * The delete confirm's sentences (DeleteItemConfirm), only those that apply, always ending
 * with "This cannot be undone."
 */
export function deletionLines(usage: ItemUsage): string[] {
  const lines: string[] = [];
  const shown = usage.projects.slice(0, 4);
  for (const project of shown) {
    lines.push(`It is in ${project.title}: ${joined(project.places)}.`);
  }
  if (usage.projects.length > shown.length) {
    lines.push(`And ${plural(usage.projects.length - shown.length, "more project", "more projects")}.`);
  }
  for (const project of usage.projects) {
    if (!project.cover) continue;
    lines.push(
      project.nextCoverLabel
        ? `It is the cover of ${project.title}'s portfolio page. ${capitalized(project.nextCoverLabel)} takes its place.`
        : `${project.title}'s portfolio page will have no cover picture until you add a final look.`,
    );
  }
  for (const flat of usage.techPackFlats) {
    lines.push(`${flat.projectTitle}'s tech pack shows the drawn flat instead of it.`);
  }
  const deleted = [
    usage.deletes.repeats > 0 ? `${plural(usage.deletes.repeats, "repeat", "repeats")} made from it in the Repeat Maker` : null,
    usage.deletes.colorways > 0 ? `${plural(usage.deletes.colorways, "colorway", "colorways")} in Colorway Studio` : null,
  ].filter((part): part is string => part !== null);
  if (deleted.length > 0) lines.push(`Also deleted: ${joined(deleted)}.`);
  const { samples, fittings, craftDocs, rangeCells, materials } = usage.photoIn;
  const outOf = [
    samples > 0 ? plural(samples, "sample", "samples") : null,
    fittings > 0 ? plural(fittings, "fitting", "fittings") : null,
    craftDocs > 0 ? plural(craftDocs, "craft study", "craft studies") : null,
    rangeCells > 0 ? "the range plan" : null,
    materials > 0 ? plural(materials, "material", "materials") : null,
  ].filter((part): part is string => part !== null);
  if (outOf.length > 0) lines.push(`It comes out of ${joined(outOf)}.`);
  if (usage.printExports > 0) lines.push("Print exports made from it keep their files.");
  lines.push("This cannot be undone.");
  return lines;
}

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

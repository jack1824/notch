import type { PaletteColor, Timestamp, UUID } from "../types";
import { lookNumbers } from "./format";
import {
  GARMENT_LENGTHS,
  GARMENT_SLOTS,
  type GarmentLength,
  type GarmentSlot,
  type LookRenumbering,
  type RangeCell,
  type RangeLook,
  type RangePlan,
} from "./types";

// The range plan's looks as a model (docs/BRANCH_AI_PLAN.md §5.3, lines 151-156; docs/SCREENS.md
// §23): a new plan from the project's look count, the edits the grid makes (add, remove, move
// and name a look, fill or clear a cell, drop a sketch in), each look's pieces, title and end
// length, the plan's sketches, and sanitizeLooks for the data boundary, since the looks are
// stored as untyped jsonb. Every edit returns new arrays and leaves its input alone. A look's
// number is its position (RangePlanner.dc.html:101), so removing or moving one returns a
// LookRenumbering for the materials and fittings that name looks by number, and listedLooks
// gives the looks their per-look lists show.

/** The most looks a plan holds. Ours: graduation ranges run 6 to 12, large ones about 30. */
export const MAX_LOOKS = 40;

/** The longest text each field keeps. Ours, in line with the tech pack's limits. */
export const MAX_TEXT = { category: 60, fabric: 120, name: 80 } as const;

/** A piece of the range: one filled cell with its look number and slot. */
export interface RangePiece {
  look_no: number;
  slot: GarmentSlot;
  cell: RangeCell;
}

export function isGarmentSlot(value: unknown): value is GarmentSlot {
  return typeof value === "string" && (GARMENT_SLOTS as readonly string[]).includes(value);
}

export function isGarmentLength(value: unknown): value is GarmentLength {
  return typeof value === "string" && (GARMENT_LENGTHS as readonly string[]).includes(value);
}

/** Position of a length from shortest (crop, 0) to longest (floor, 5). */
export function lengthRank(length: GarmentLength): number {
  return GARMENT_LENGTHS.indexOf(length);
}

export function emptyCell(): RangeCell {
  return { sketch_item_id: null, category: "", length: null, color: null, fabric: null, material_id: null };
}

export function emptyLook(): RangeLook {
  return {
    name: null,
    cells: { top: null, bottom: null, dress: null, outerwear: null, accessory: null },
  };
}

/**
 * A new plan with the project's planned number of looks (projects.look_count), all empty.
 * No count gives one look to start from; the count is kept to 0 to MAX_LOOKS.
 */
export function newRangePlan(projectId: UUID, lookCount: number | null, now: Timestamp): RangePlan {
  const count = lookCount === null || !Number.isFinite(lookCount) ? 1 : Math.min(MAX_LOOKS, Math.max(0, Math.floor(lookCount)));
  return { project_id: projectId, looks: Array.from({ length: count }, emptyLook), updated_at: now };
}

// ---------------------------------------------------------------------------------------
// Reading looks
// ---------------------------------------------------------------------------------------

/** A look's filled cells, in slot order. */
export function lookPieces(look: RangeLook, lookNo: number): RangePiece[] {
  return GARMENT_SLOTS.flatMap((slot) => {
    const cell = look.cells[slot];
    return cell ? [{ look_no: lookNo, slot, cell }] : [];
  });
}

/** Every piece of the range, look by look, in slot order. */
export function rangePieces(looks: readonly RangeLook[]): RangePiece[] {
  return looks.flatMap((look, index) => lookPieces(look, index + 1));
}

/**
 * Each sketch in the plan once, in look and slot order, however many cells show it. The
 * critic panel's count ("11 sketches", RangePlanner.dc.html:64) and the images sent to the
 * Range Critic both come from here, so they always agree.
 */
export function rangeSketchIds(looks: readonly RangeLook[]): UUID[] {
  const ids = new Set<UUID>();
  for (const { cell } of rangePieces(looks)) if (cell.sketch_item_id) ids.add(cell.sketch_item_id);
  return [...ids];
}

export function isEmptyLook(look: RangeLook): boolean {
  return GARMENT_SLOTS.every((slot) => look.cells[slot] === null);
}

/**
 * Where a look ends: the longest length among its pieces, outer layers included (a floor
 * coat ends the look at the floor), or null when none of its pieces has a length. Look 3 of
 * the mockup, an apron dress at the knee over a wide trouser at the ankle, ends at the ankle.
 */
export function lookEnd(look: RangeLook): GarmentLength | null {
  let end: GarmentLength | null = null;
  for (const slot of GARMENT_SLOTS) {
    const length = look.cells[slot]?.length ?? null;
    if (length !== null && (end === null || lengthRank(length) > lengthRank(end))) end = length;
  }
  return end;
}

/** The slots a look's title is taken from, the piece that defines the look first. */
const TITLE_ORDER: readonly GarmentSlot[] = ["outerwear", "dress", "top", "bottom", "accessory"];

/** "Chore coat" → "chore coat", but "CB pocket bag" keeps its capitals. */
function asTail(text: string): string {
  const second = text.charAt(1);
  return second !== "" && second === second.toUpperCase() && second !== second.toLowerCase()
    ? text
    : text.charAt(0).toLowerCase() + text.slice(1);
}

/**
 * "Look 4, chore coat" (FitLog.dc.html:44): the look's name when it has one, otherwise its
 * main piece (outerwear, then dress, top, bottom, accessory). "Look 6" when nothing is named.
 */
export function lookTitle(look: RangeLook, lookNo: number): string {
  const name = look.name?.trim();
  if (name) return `Look ${lookNo}, ${name}`;
  for (const slot of TITLE_ORDER) {
    const category = look.cells[slot]?.category.trim();
    if (category) return `Look ${lookNo}, ${asTail(category)}`;
  }
  return `Look ${lookNo}`;
}

// ---------------------------------------------------------------------------------------
// Edits
// ---------------------------------------------------------------------------------------

export function canAddLook(looks: readonly RangeLook[]): boolean {
  return looks.length < MAX_LOOKS;
}

/** Adds an empty look at the end; at MAX_LOOKS the looks come back unchanged. */
export function addLook(looks: readonly RangeLook[]): RangeLook[] {
  return canAddLook(looks) ? [...looks, emptyLook()] : [...looks];
}

function inRange(looks: readonly RangeLook[], lookNo: number): boolean {
  return Number.isInteger(lookNo) && lookNo >= 1 && lookNo <= looks.length;
}

/**
 * Removes look `lookNo`; the looks after it move up one. The renumbering lists the removed
 * look (to null) and every look that moved. A number outside the plan changes nothing.
 */
export function removeLook(
  looks: readonly RangeLook[],
  lookNo: number,
): { looks: RangeLook[]; renumbering: LookRenumbering } {
  if (!inRange(looks, lookNo)) return { looks: [...looks], renumbering: [] };
  const renumbering: LookRenumbering = [{ from: lookNo, to: null }];
  for (let no = lookNo + 1; no <= looks.length; no++) renumbering.push({ from: no, to: no - 1 });
  return { looks: looks.filter((_, index) => index !== lookNo - 1), renumbering };
}

/**
 * Moves look `from` to position `to` (both 1 to N); the looks between shift by one. The
 * renumbering lists every look whose number changed.
 */
export function moveLook(
  looks: readonly RangeLook[],
  from: number,
  to: number,
): { looks: RangeLook[]; renumbering: LookRenumbering } {
  if (!inRange(looks, from) || !inRange(looks, to) || from === to) return { looks: [...looks], renumbering: [] };
  const order = looks.map((_, index) => index + 1);
  order.splice(to - 1, 0, ...order.splice(from - 1, 1));
  const renumbering: LookRenumbering = order.flatMap((oldNo, index) =>
    oldNo === index + 1 ? [] : [{ from: oldNo, to: index + 1 }],
  );
  return { looks: order.map((oldNo) => looks[oldNo - 1]), renumbering };
}

/** What a look number becomes after an edit: the same, a new number, or null if removed. */
export function renumberedLook(lookNo: number, renumbering: LookRenumbering): number | null {
  const change = renumbering.find((entry) => entry.from === lookNo);
  return change ? change.to : lookNo;
}

/**
 * The look numbers a per-look list shows (the materials' totals per look, the Fit Log's looks
 * pane): every look from 1 to `lookCount`, the range plan's looks, then any higher look in
 * `used` that has data, ascending. A count that is not a finite number counts as 0, and the
 * run from 1 stops at MAX_LOOKS. Looks past the plan with no data are left out, so a stray
 * look 900 adds one row, not 900.
 */
export function listedLooks(lookCount: number, used: Iterable<number>): number[] {
  const count = Number.isFinite(lookCount) ? Math.min(MAX_LOOKS, Math.max(0, Math.floor(lookCount))) : 0;
  const planned = Array.from({ length: count }, (_, index) => index + 1);
  return [...planned, ...lookNumbers(used).filter((no) => no > count)];
}

/** Fills (or with null, clears) one cell. The cell is cleaned as sanitizeCell does. */
export function setCell(
  looks: readonly RangeLook[],
  lookNo: number,
  slot: GarmentSlot,
  cell: RangeCell | null,
): RangeLook[] {
  if (!inRange(looks, lookNo) || !isGarmentSlot(slot)) return [...looks];
  const clean = cell === null ? null : sanitizeCell(cell);
  return looks.map((look, index) =>
    index === lookNo - 1 ? { ...look, cells: { ...look.cells, [slot]: clean } } : look,
  );
}

/**
 * Drops a sketch into a cell (docs/BRANCH_AI_PLAN.md:155, "Drag sketches from the Ideation
 * stage into cells"): a filled cell keeps its details and takes the new sketch; an empty cell
 * becomes a piece with only the sketch, to be named.
 */
export function placeSketch(
  looks: readonly RangeLook[],
  lookNo: number,
  slot: GarmentSlot,
  sketchItemId: UUID,
): RangeLook[] {
  if (!inRange(looks, lookNo) || !isGarmentSlot(slot)) return [...looks];
  const current = looks[lookNo - 1].cells[slot] ?? emptyCell();
  return setCell(looks, lookNo, slot, { ...current, sketch_item_id: sketchItemId });
}

/** Names a look ("the rain dress"); an empty name clears it. */
export function setLookName(looks: readonly RangeLook[], lookNo: number, name: string | null): RangeLook[] {
  if (!inRange(looks, lookNo)) return [...looks];
  const clean = cleanText(name, MAX_TEXT.name);
  return looks.map((look, index) => (index === lookNo - 1 ? { ...look, name: clean } : look));
}

// ---------------------------------------------------------------------------------------
// The data boundary
// ---------------------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Single-spaced, trimmed and cut to `max` characters; empty or not a string gives null. */
function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/\s+/g, " ").trim().slice(0, max).trim();
  return trimmed === "" ? null : trimmed;
}

function cleanId(value: unknown): UUID | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/** A palette color with a name and a six-digit hex (uppercased), or null. */
export function sanitizeColor(value: unknown): PaletteColor | null {
  if (!isRecord(value) || typeof value.hex !== "string") return null;
  const hex = value.hex.trim();
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return null;
  return { name: cleanText(value.name, MAX_TEXT.category) ?? hex.toUpperCase(), hex: hex.toUpperCase() };
}

/** A cell from untyped data, or null when it is not an object. Bad fields become empty. */
export function sanitizeCell(value: unknown): RangeCell | null {
  if (!isRecord(value)) return null;
  return {
    sketch_item_id: cleanId(value.sketch_item_id),
    category: cleanText(value.category, MAX_TEXT.category) ?? "",
    length: isGarmentLength(value.length) ? value.length : null,
    color: sanitizeColor(value.color),
    fabric: cleanText(value.fabric, MAX_TEXT.fabric),
    material_id: cleanId(value.material_id),
  };
}

/**
 * Looks from the stored jsonb (or anything else): not a list gives no looks, a look that is
 * not an object becomes an empty look, every slot is present, and the list stops at
 * MAX_LOOKS. Run it on every read of range_plans.looks before the other functions.
 */
export function sanitizeLooks(raw: unknown): RangeLook[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_LOOKS).map((value) => {
    const look = emptyLook();
    if (!isRecord(value)) return look;
    look.name = cleanText(value.name, MAX_TEXT.name);
    const cells = isRecord(value.cells) ? value.cells : {};
    for (const slot of GARMENT_SLOTS) look.cells[slot] = sanitizeCell(cells[slot]);
    return look;
  });
}

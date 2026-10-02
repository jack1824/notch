import type { Garment } from "@/components/ui/GarmentPlaceholder";
import { DEFAULT_SAMPLE_SIZE, DEFAULT_SIZES } from "@/lib/constants";
import type { BomLine, FlatCallout, Measurement, TechPack, UUID } from "@/lib/types";

// The tech pack builder's pure logic (docs/SCREENS.md §10): a blank pack for a project,
// point-of-measure letters, the girth grading rule, sizes, the number handling of the
// measurement cells, and what the builder sends to saveTechPack (src/app/studio/actions.ts),
// which keeps the pack in the store's tech_packs table.

/** Points of measure a new pack starts with, by the project's garment. */
export const STARTER_POINTS: Record<Garment, readonly string[]> = {
  dress: ["Bust", "Waist", "CB length", "Sleeve length", "Hem sweep"],
  jacket: ["Chest", "Waist", "CB length", "Sleeve length", "Hem"],
  kurta: ["Chest", "Waist", "CB length", "Sleeve length", "Hem"],
  trouser: ["Waist", "Hip", "Inseam", "Outseam", "Leg opening"],
};

/** Tolerance, in cm, of a new point of measure. */
export const STARTER_TOLERANCE = 1;

/** The sizes "Add a size" offers after the default four, in order. */
export const EXTRA_SIZES: readonly string[] = ["XL", "XXL"];

/** Grading step a pack starts with: +5 cm per size on girth (TechPack.dc.html:66). */
export const DEFAULT_GRADING_STEP = 5;

/** The largest measurement and tolerance, in cm, the store takes (saveTechPack). */
export const MAX_CM = 1000;
export const MAX_TOLERANCE = 100;

/** The longest text the store keeps in each field (saveTechPack). */
export const MAX_LENGTH = { pointName: 120, item: 120, details: 300, qty: 40 } as const;

/** The most rows the store keeps (saveTechPack): the add buttons stop there. */
export const MAX_ROWS = { measurements: 60, bom: 60, callouts: 80 } as const;

/** What saveTechPack takes: the pack as the student edits it, without its ids and date. */
export type TechPackInput = Pick<TechPack, "look_name" | "sizes" | "sample_size" | "measurements" | "bom" | "flats">;

export function techPackInput(pack: TechPack): TechPackInput {
  const { look_name, sizes, sample_size, measurements, bom, flats } = pack;
  return { look_name, sizes, sample_size, measurements, bom, flats };
}

/** 0 → "A", 25 → "Z", 26 → "AA", as spreadsheet columns. */
export function letterAt(index: number): string {
  let n = Math.max(0, Math.floor(index));
  let label = "";
  do {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return label;
}

/** The first letter (A, B, C...) that is not in `used`. */
export function nextFreeLetter(used: readonly string[]): string {
  const taken = new Set(used.map((label) => label.trim().toUpperCase()));
  for (let index = 0; ; index++) {
    const label = letterAt(index);
    if (!taken.has(label)) return label;
  }
}

/** Where a front measure line's letter goes: which starter point it shows, and its spot. */
export interface MeasureCallout {
  /** An index into the garment's STARTER_POINTS. */
  point: number;
  /** 0-1 of the flat's box, as FlatCallout. */
  x: number;
  y: number;
}

/**
 * A blank pack for a project that has none yet ("Start a tech pack"). `measureLines` are
 * the front flat's measure lines (FLAT_DRAWINGS in ./flats): each gets a callout with the
 * letter of the point of measure it shows, so the flat opens labeled like the table.
 */
export function startTechPack(
  projectId: UUID,
  garment: Garment,
  now: string,
  measureLines: readonly MeasureCallout[] = [],
): TechPack {
  const points = STARTER_POINTS[garment];
  return {
    id: `new-${projectId}`,
    project_id: projectId,
    look_name: "Look 1",
    sizes: [...DEFAULT_SIZES],
    sample_size: DEFAULT_SAMPLE_SIZE,
    measurements: points.map((name, index) => ({
      code: letterAt(index),
      name,
      values: {},
      tolerance: STARTER_TOLERANCE,
    })),
    bom: [emptyBomLine()],
    flats: {
      front: null,
      back: null,
      callouts: measureLines
        .filter((line) => line.point >= 0 && line.point < points.length)
        .map((line) => ({ flat: "front", x: clampUnit(line.x), y: clampUnit(line.y), label: letterAt(line.point) })),
    },
    updated_at: now,
  };
}

export function emptyBomLine(): BomLine {
  return { item: "", details: "", qty: "" };
}

/** A new, empty point of measure with the next free letter. */
export function newMeasurement(measurements: readonly Measurement[]): Measurement {
  return {
    code: nextFreeLetter(measurements.map((measurement) => measurement.code)),
    name: "",
    values: {},
    tolerance: STARTER_TOLERANCE,
  };
}

// ---------------------------------------------------------------------------------------
// Grading
// ---------------------------------------------------------------------------------------

/** Girth measurements, the rows "+N per size on girth" fills. */
const GIRTH_PREFIXES = ["bust", "chest", "waist", "hip", "hem sweep", "seat"];

export function isGirth(name: string): boolean {
  const lower = name.trim().toLowerCase();
  return GIRTH_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

/** Rounds to 0.1 cm and drops float noise (83.00000001 → 83). */
export function roundCm(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Fills every girth row from its sample-size value, plus or minus `step` cm per size away
 * from the sample size. Rows without a sample value are left as they are, and a size the
 * step would take below 0 or past MAX_CM is left empty. Returns the new measurements and
 * how many rows were graded.
 */
export function gradeGirths(
  measurements: readonly Measurement[],
  sizes: readonly string[],
  sampleSize: string,
  step: number,
): { measurements: Measurement[]; graded: number } {
  const sampleIndex = sizes.indexOf(sampleSize);
  let graded = 0;
  const next = measurements.map((measurement) => {
    const base = measurement.values[sampleSize];
    if (sampleIndex < 0 || base === undefined || !isGirth(measurement.name)) return measurement;
    graded++;
    const values: Measurement["values"] = { ...measurement.values };
    sizes.forEach((size, index) => {
      const value = roundCm(base + (index - sampleIndex) * step);
      if (value >= 0 && value <= MAX_CM) values[size] = value;
      else delete values[size];
    });
    return { ...measurement, values };
  });
  return { measurements: next, graded };
}

// ---------------------------------------------------------------------------------------
// Sizes
// ---------------------------------------------------------------------------------------

/** The next size "Add a size" appends (XL, then XXL), or null when both are there. */
export function nextExtraSize(sizes: readonly string[]): string | null {
  return EXTRA_SIZES.find((size) => !sizes.includes(size)) ?? null;
}

/** Sizes the student added, which can be removed again (never the sample size). */
export function isRemovableSize(size: string, sampleSize: string): boolean {
  return EXTRA_SIZES.includes(size) && size !== sampleSize;
}

/** Adds an extra size after the others, keeping XL before XXL. */
export function withSize(sizes: readonly string[], size: string): string[] {
  const own = sizes.filter((candidate) => !EXTRA_SIZES.includes(candidate));
  const extras = EXTRA_SIZES.filter((candidate) => candidate === size || sizes.includes(candidate));
  return sizes.includes(size) ? [...sizes] : [...own, ...extras];
}

export function withoutSize(pack: TechPack, size: string): TechPack {
  return {
    ...pack,
    sizes: pack.sizes.filter((candidate) => candidate !== size),
    measurements: pack.measurements.map((measurement) => {
      const values = { ...measurement.values };
      delete values[size];
      return { ...measurement, values };
    }),
  };
}

// ---------------------------------------------------------------------------------------
// Numbers in cells
// ---------------------------------------------------------------------------------------

/** What a measurement cell shows: "" for an empty cell (never 0), "23.5" for 23.5. */
export function formatCm(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "";
  return String(Math.round(value * 100) / 100);
}

/**
 * Keeps what can be part of a decimal: digits and one point. A comma counts as the point,
 * as phones in many locales type it.
 */
export function sanitizeDecimal(text: string): string {
  const cleaned = text.replace(/,/g, ".").replace(/[^\d.]/g, "");
  const [whole, ...rest] = cleaned.split(".");
  return rest.length > 0 ? `${whole}.${rest.join("")}` : whole;
}

/** "" → undefined (an empty cell), "23." → 23, "." → null (not a number yet). */
export function parseDecimal(text: string): number | undefined | null {
  const trimmed = text.trim();
  if (trimmed === "") return undefined;
  if (!/^\d*\.?\d*$/.test(trimmed) || trimmed === ".") return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

// ---------------------------------------------------------------------------------------
// Callouts and the bill of materials
// ---------------------------------------------------------------------------------------

/** Keeps a callout inside its flat's box, at 0.1% steps. */
export function clampUnit(value: number): number {
  return Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000;
}

/** Moves a callout by dx and dy (fractions of the flat's box), staying inside it. */
export function nudge(callout: FlatCallout, dx: number, dy: number): FlatCallout {
  return { ...callout, x: clampUnit(callout.x + dx), y: clampUnit(callout.y + dy) };
}

/** "[qty]" in the mockup data is a placeholder for a value still to come, not a value. */
export function isPlaceholderText(text: string): boolean {
  return /^\[[^\]]*\]$/.test(text.trim());
}

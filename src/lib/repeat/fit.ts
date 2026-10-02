import { formatCm } from "./size";

// Fabric width fit (docs/BRANCH_AI_PLAN.md §6.1, "Fabric width fit"; ported from
// docs/mockups/RepeatMaker.dc.html:134-144). Printers scale or crop a tile that does not fit
// the fabric width a whole number of times, so the check counts the tiles across and warns
// when the partial tile at the edge is larger than 2% of the width (the plan's rule, and
// docs/mockups/README-v2.md: "partial tile over 2% of width = warning"). A partial tile of
// exactly 2% still fits.
//
// The mockup also lets a last tile that falls short of a whole one by under 2% fit
// (`size - rem < width * 0.02`), so a 28.3 cm tile on 112 cm reads as fitting with a 27.1 cm
// partial tile. That is not the plan's rule, and docs/SCREENS.md repeats the plan's, so it
// is left out: the partial tile warns, and the suggestions offer 28 cm.
//
// Mockup numbers on 44 inch (112 cm) fabric: 28 cm → 4 full tiles; 32 cm → 3.5 tiles, a
// 16 cm cut-off, "Try 28 cm or 37.3 cm"; 37.3 cm → 3 full tiles.

export interface FabricWidth {
  id: string;
  /** Nominal width in inches, as fabric is sold. */
  inches: number;
  /** Usable width in cm, as the plan rounds it. */
  cm: number;
  /** "44 inch", as the mockup writes it. */
  label: string;
}

/** Common fabric widths (§6.1), narrowest first. 44 inch is the mockup's default. */
export const FABRIC_WIDTHS: readonly FabricWidth[] = [
  { id: "36in", inches: 36, cm: 91, label: "36 inch" },
  { id: "44in", inches: 44, cm: 112, label: "44 inch" },
  { id: "58in", inches: 58, cm: 147, label: "58 inch" },
  { id: "60in", inches: 60, cm: 152, label: "60 inch" },
];

export const DEFAULT_FABRIC_WIDTH_CM = 112;

/** The share of the fabric width a leftover may take before the check warns. */
export const FIT_TOLERANCE = 0.02;

/** "44 inch" for a standard width (within half a cm), else "120 cm". */
export function fabricWidthLabel(widthCm: number): string {
  return standardWidth(widthCm)?.label ?? `${formatCm(widthCm)} cm`;
}

/** The standard width this is, if any. */
export function standardWidth(widthCm: number): FabricWidth | undefined {
  return FABRIC_WIDTHS.find((width) => Math.abs(width.cm - widthCm) <= 0.5);
}

export interface FabricFit {
  fabricWidthCm: number;
  tileWidthCm: number;
  /** Tiles across the width, with the fraction: 3.5 for 32 cm tiles on 112 cm. */
  tilesAcross: number;
  /** Whole tiles that print across the width. */
  fullTiles: number;
  /** The width of the cut-off tile at the edge, in cm (0 when the tiles fit exactly). */
  partialCm: number;
  /** True when the partial tile is at most 2% of the width. */
  fits: boolean;
  /** How the fit reads: exact, a small leftover (at most 2% of the width), or a real cut-off tile. */
  kind: "exact" | "leftover" | "partial";
  /**
   * Tile widths that fit the fabric whole, nearest first: [28, 37.3] for 32 cm on 112 cm.
   * Each is rounded down, so it never overshoots the width. Empty when the tile fits.
   */
  suggestions: number[];
}

/**
 * How a tile width fits a fabric width. Returns null when either width is not a positive
 * number.
 */
export function fabricFit(fabricWidthCm: number, tileWidthCm: number): FabricFit | null {
  if (!(fabricWidthCm > 0) || !(tileWidthCm > 0) || !Number.isFinite(fabricWidthCm) || !Number.isFinite(tileWidthCm)) {
    return null;
  }
  const tolerance = fabricWidthCm * FIT_TOLERANCE;
  const tilesAcross = fabricWidthCm / tileWidthCm;
  let fullTiles = Math.floor(tilesAcross);
  let partialCm = fabricWidthCm - fullTiles * tileWidthCm;
  // Float noise: 3 tiles of 37.333... must not read as 2 tiles and a 37.333 cm leftover.
  if (tileWidthCm - partialCm < 1e-9) {
    fullTiles += 1;
    partialCm = 0;
  }
  if (partialCm < 1e-9) partialCm = 0;

  // "Larger than 2%" warns, so exactly 2% fits (with room for float noise: 112 * 0.02).
  const kind: FabricFit["kind"] = partialCm === 0 ? "exact" : partialCm <= tolerance + 1e-9 ? "leftover" : "partial";
  const fits = kind !== "partial";
  return {
    fabricWidthCm,
    tileWidthCm,
    tilesAcross,
    fullTiles,
    partialCm,
    fits,
    kind,
    suggestions: fits ? [] : fittingTileWidths(fabricWidthCm, tileWidthCm),
  };
}

/**
 * The two tile widths nearest to `tileWidthCm` that fit the fabric a whole number of times
 * (fabric / n for the n just above and just below), nearest first. Each is rounded down to
 * 0.1 cm (0.01 cm when the 0.1 cm cut-offs would add up to more than 2%, the exact width
 * when even that would), since rounding up would make the last tile overshoot the fabric. A
 * tile wider than the fabric gets the fabric width and half of it.
 */
export function fittingTileWidths(fabricWidthCm: number, tileWidthCm: number): number[] {
  const across = fabricWidthCm / tileWidthCm;
  const counts = across < 1 ? [1, 2] : [Math.ceil(across), Math.floor(across)];
  const widths = [...new Set(counts)].map((n) => roundFitting(fabricWidthCm, fabricWidthCm / n));
  return widths.sort((a, b) => Math.abs(a - tileWidthCm) - Math.abs(b - tileWidthCm));
}

function roundFitting(fabricWidthCm: number, exact: number): number {
  for (const steps of [10, 100]) {
    // The 1e-9 keeps an exact 28 (or 27.999999...) from rounding down to 27.9.
    const rounded = Math.floor(exact * steps + 1e-9) / steps;
    if (rounded > 0 && fabricFit(fabricWidthCm, rounded)?.fits) return rounded;
  }
  return exact;
}

/**
 * "3.5" tiles across: one decimal, or two when one decimal would read as a whole number for a
 * fit that is not whole (1.96 tiles, not "2.0").
 */
export function formatTilesAcross(tilesAcross: number): string {
  const one = tilesAcross.toFixed(1);
  return Number(one) === Math.round(Number(one)) && Math.abs(tilesAcross - Math.round(tilesAcross)) > 1e-9
    ? tilesAcross.toFixed(2)
    : one;
}

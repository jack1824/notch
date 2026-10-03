import type { Hex, PaletteColor, Timestamp, UUID } from "../types";

// Types for Colorway Studio (docs/BRANCH_AI_PLAN.md §4.2, lines 107-114; docs/SCREENS.md §16,
// lines 239-245; mockup docs/mockups/Colorways.dc.html, script lines 87-115). A colorway is a
// recolor of the student's own print: every source color of the print is mapped to a target
// color, and the design itself never changes (Colorways.dc.html:77).
//
// The saved record matches the `colorways` table (docs/DATA_MODEL.md, lines 204-214; plan §8,
// "Data model additions"), keys snake_case like src/lib/types.ts. The data model leaves the mapping open;
// the choice made here: `palette[i]` is the target of source color i, where the source colors
// are `extractColors(print, palette.length)` in the order it returns them (most pixels first).
// The quantizer is deterministic and always returns exactly min(N, the print's colors), so
// quantizing again with the saved length gives the same colors and a saved colorway maps back
// onto its print without storing the source colors. Changing the quantizer would move saved
// colorways onto other colors: storing each target's source hex in `palette` would remove
// that dependence (an open decision for N2's migration).

/** A row of the `colorways` table. */
export interface Colorway {
  id: UUID;
  owner_id: UUID;
  project_id: UUID;
  /** The print it recolors (an item). */
  source_item_id: UUID;
  /** When the print came from the Repeat Maker. */
  repeat_id: UUID | null;
  /** The target colors, one per source color, in the source colors' order (see above). */
  palette: PaletteColor[];
  /** The exported recolor, saved as an item; null until exported. */
  output_item_id: UUID | null;
  /** The student's name for it, up to 80 characters ("Rust and indigo"); null until named (step 5). */
  name: string | null;
  created_at: Timestamp;
}

/**
 * RGBA pixels as a canvas's getImageData gives them (4 bytes per pixel, not premultiplied).
 * A real ImageData fits; tests build plain objects.
 */
export interface ImageDataLike {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

/** One color of the print after quantizing. */
export interface SourceColor {
  /** "#E6DCC8", uppercase. */
  hex: Hex;
  /** The nearest curated color name (src/lib/palette.ts), e.g. "Raw khadi". */
  name: string;
  /** Pixels of this color (opaque pixels only). */
  count: number;
  /** count over all opaque pixels, 0–1. */
  share: number;
}

/** Where a set of target colors comes from: the mockup's "Palette source" select (Colorways.dc.html:37-41). */
export type PaletteSourceKind = "project" | "swatchbook" | "assistant" | "manual";

export interface PaletteSource {
  /** Stable: "project:<id>", "item:<id>", "assistant:<n>" or "manual". */
  id: string;
  kind: PaletteSourceKind;
  /** The option text: "Monsoon project palette", "Swatchbook, Laterite wall after rain", "Pick colors myself". */
  label: string;
  colors: PaletteColor[];
}

/**
 * One card in the colorway grid (Colorways.dc.html:48-61), as the studio holds it while the
 * student works. Saving turns it into a `Colorway` row (colorwayRecord in variants.ts).
 */
export interface ColorwayVariant {
  /** Unique within the grid, stable while the card is not regenerated. */
  key: string;
  /** "Original", or the name of its leading color ("Monsoon grey"). */
  name: string;
  /** The target of each source color, in the source colors' order. */
  targets: PaletteColor[];
  /**
   * Per source color: kept when regenerating (Colorways.dc.html:74 and 77). On the original,
   * a lock means "keep this color as it is in every colorway".
   */
  locks: boolean[];
  /** The print's own colors. Never regenerated. */
  original: boolean;
  /** The palette source it was made from; null for the original and for hand-made cards. */
  paletteId: string | null;
  /** Its recipe's place in the candidate list (variants.ts), so regenerating moves on; -1 for none. */
  recipe: number;
}

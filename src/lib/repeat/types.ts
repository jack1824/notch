import type { PreflightCheck } from "../preflight/types";
import type { Hex, Timestamp, UUID } from "../types";

// Types for the Repeat Maker (docs/BRANCH_AI_PLAN.md §4.1, milestone N2). `Repeat` is one row
// of the `repeats` table, 1:1 with docs/DATA_MODEL.md ("repeats (Repeat Maker, N2)"), with
// keys in snake_case like src/lib/types.ts. The layout ids are the data model's; the
// mockup's script (RepeatMaker.dc.html:133) calls half-drop "half".

/** How tiles are placed. `custom` uses the row's offset_x_pct (step) or offset_y_pct (drop). */
export type RepeatLayout = "straight" | "half_drop" | "brick" | "mirror" | "custom";

/**
 * The repeats.settings jsonb (§8: "scale, rotation, spacing, background color"). The plan
 * names the settings but not their units; these are the engine's choices.
 */
export interface RepeatSettings {
  /** Motif scale in percent of its fitted size. The mockup's slider runs 50 to 150 (RepeatMaker.dc.html:90). */
  scale: number;
  /** Motif rotation in degrees, clockwise. */
  rotation: number;
  /** Extra space around the motif inside the tile, in percent of the tile size. */
  spacing: number;
  /** The tile's background, behind the motif and under any transparent pixels. */
  background: Hex;
  /**
   * The fabric width the fit check runs against, in cm (BRANCH_AI_PLAN.md §6.1 lists 91, 112,
   * 147 and 152, plus custom). Not a column in §8; kept here so the check reruns the same way.
   */
  fabric_width_cm?: number;
}

/** One row of `repeats` (docs/DATA_MODEL.md). */
export interface Repeat {
  id: UUID;
  owner_id: UUID;
  project_id: UUID;
  /** The motif image (an item). */
  motif_item_id: UUID;
  layout: RepeatLayout;
  /** Custom step: how far each row shifts sideways, in percent of the tile width (0 to 100). */
  offset_x_pct: number;
  /** Custom drop: how far each column shifts down, in percent of the tile height (0 to 100). */
  offset_y_pct: number;
  /** Real-world tile size. */
  tile_w_cm: number;
  tile_h_cm: number;
  /** Export resolution, default 300. */
  dpi: number;
  settings: RepeatSettings;
  /** The exported repeat, saved as an item. */
  output_item_id: UUID | null;
  /** The last preflight results (§6.1), as returned by src/lib/preflight. */
  preflight: PreflightCheck[] | null;
  created_at: Timestamp;
}

/**
 * What the layout math needs from a repeat: the layout and, for `custom`, its offsets. The
 * offsets are ignored for the other layouts (half-drop is a 50% drop, brick a 50% step).
 */
export interface RepeatGeometry {
  layout: RepeatLayout;
  /** Custom step, percent of the tile width. */
  offsetXPct?: number;
  /** Custom drop, percent of the tile height. */
  offsetYPct?: number;
}

/**
 * The pixels of an image, shaped like the browser's ImageData (RGBA, 4 bytes per pixel, rows
 * top to bottom) so a canvas's getImageData() result can be passed straight in. Tests and
 * workers can build one from a plain Uint8ClampedArray.
 */
export interface ImageDataLike {
  readonly width: number;
  readonly height: number;
  readonly data: ArrayLike<number>;
}

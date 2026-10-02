// Print check results (docs/BRANCH_AI_PLAN.md §6.1, "Preflight rules (src/lib/preflight/)").
// The plan's shape is { id, level: "error" | "warning" | "info", message, fix? }; docs/SCREENS.md
// adds that every check has an "ok" level, so a result's `status` is "pass", "info",
// "warning" or "error" (the design system's success, info, warning and error colors,
// docs/DESIGN_SYSTEM.md "Status colors"). Errors block the export; warnings and notes do not
// (SCREENS.md §26). Results are plain JSON, stored as repeats.preflight and
// print_exports.preflight (docs/DATA_MODEL.md).

export type CheckStatus = "pass" | "info" | "warning" | "error";

/** The fabric checks, in the plan's order (§6.1, "Fabric prints"). */
export type FabricCheckId =
  | "seamless_edges"
  | "resolution"
  | "fabric_width"
  | "file_format"
  | "color_mode"
  | "screen_colors"
  | "tile_cropped";

/** The paper checks, in the plan's order (§6.1, "Paper"). */
export type PaperCheckId = "page_size" | "bleed" | "image_resolution" | "fonts";

export type CheckId = FabricCheckId | PaperCheckId;

/** One-click fixes the UI can offer (§6.1: "Fixes are one click when possible"). */
export type FixId = "add_bleed" | "export_png" | "export_at_dpi" | "set_tile_width";

export interface CheckFix {
  id: FixId;
  /** The button text, e.g. "Add 3 mm bleed for me" (PrintStudio.dc.html:77). */
  label: string;
  /** The value the fix sets, when it sets one: the tile width in cm, the DPI, the bleed in mm. */
  value?: number;
}

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export interface PreflightCheck {
  id: CheckId;
  status: CheckStatus;
  /** The check's name in the list: "Seamless edges", "Fits 44 inch fabric". */
  title: string;
  /** What was found and what to do, in plain words, for the student. */
  message: string;
  /** The numbers behind it (DPI, cm, px, counts, mismatched edge stretches) for mono labels and highlights. */
  detail: { [key: string]: JsonValue };
  fix?: CheckFix;
}

import { DEFAULT_DPI } from "../repeat/size";
import { BLEED_MM, pageSize, pagePixels, type Orientation, type PageSize, type PaperSizeName } from "./sizes";

// Print Studio export presets (docs/BRANCH_AI_PLAN.md §6.2; docs/SCREENS.md §26; ported from
// docs/mockups/PrintStudio.dc.html:95-96). The ids are print_exports.preset in
// docs/DATA_MODEL.md. Labels and the second line ("meta") are the mockup's (but see the A3
// jury board below); the plan's spec
// sheet, which the mockup does not draw, is added after the tech pack.
//
// Differences from the mockup, following the plan (docs/SCREENS.md, "Checks follow the
// plan's rules"): the colorway sheet is an A3 paper print and runs the paper checks (the
// mockup's script runs the fabric checks for it, PrintStudio.dc.html:96). Orientations: the
// A3 jury board is landscape (the mockup's "A3 landscape, matches the preset"), the A4
// portfolio is landscape like the portfolio generator's PDF (SCREENS.md §8), the colorway
// sheet is landscape to set its colorways side by side (Colorways.dc.html), and the A2
// display board, tech pack and spec sheet are portrait (the docs do not say; these are the
// engine's choices). The page size check accepts either orientation of the right sheet, so
// orientations only set what the export makes. The A3 jury board's second line follows its
// page, "420 x 297 mm, PDF": the mockup writes "297 x 420 mm" there but calls the same board
// "A3 landscape" in its page check (PrintStudio.dc.html:95 and 104), so the line and the
// check would otherwise name two different sheets.

export type PresetId =
  | "fabric_sample"
  | "a3_jury_board"
  | "a2_display_board"
  | "a4_portfolio"
  | "colorway_sheet"
  | "tech_pack"
  | "spec_sheet";

/** Which check set runs (§6.1) and which kind of print partner takes the file (§6.3). */
export type PrintMedium = "fabric" | "paper";

export type ExportFormat = "png" | "tiff" | "svg" | "pdf";

export interface ExportPreset {
  id: PresetId;
  /** The preset button's first line (PrintStudio.dc.html:95). */
  label: string;
  /** Its second line, mono in the mockup. Where it gives a size, it is the page's, width first. */
  meta: string;
  medium: PrintMedium;
  /** The sheet, for paper presets; null for the fabric sample (its size is the tile's). */
  page: { size: PaperSizeName; orientation: Orientation } | null;
  /** Files the export makes. The fabric sample adds SVG when the motif is vector (§4.1). */
  formats: ExportFormat[];
  /** Export resolution. 300 DPI is the standard for fashion prints (§1.4, §6.1). */
  dpi: number;
  /** The bleed the export adds when artwork runs to the edge (§6.1), in mm. 0 for fabric. */
  bleedMm: number;
  /** For the partner message: what is being printed ("A3 board") and a suggested paper, or null to leave a placeholder. */
  handoff: { noun: string; paper: string | null };
}

/** All seven presets, in the order the picker lists them (the mockup's, then the spec sheet). */
export const EXPORT_PRESETS: readonly ExportPreset[] = [
  {
    id: "fabric_sample",
    label: "Fabric sample",
    meta: "Seamless tile, real size",
    medium: "fabric",
    page: null,
    formats: ["png", "tiff"],
    dpi: DEFAULT_DPI,
    bleedMm: 0,
    handoff: { noun: "repeat file", paper: null },
  },
  {
    id: "a3_jury_board",
    label: "A3 jury board",
    meta: "420 x 297 mm, PDF",
    medium: "paper",
    page: { size: "A3", orientation: "landscape" },
    formats: ["pdf"],
    dpi: DEFAULT_DPI,
    bleedMm: BLEED_MM,
    // The mockup's message (PrintStudio.dc.html:118).
    handoff: { noun: "A3 board", paper: "250 gsm matte" },
  },
  {
    id: "a2_display_board",
    label: "A2 display board",
    meta: "420 x 594 mm, PDF",
    medium: "paper",
    page: { size: "A2", orientation: "portrait" },
    formats: ["pdf"],
    dpi: DEFAULT_DPI,
    bleedMm: BLEED_MM,
    handoff: { noun: "A2 board", paper: "250 gsm matte" },
  },
  {
    id: "a4_portfolio",
    label: "A4 portfolio",
    meta: "Full project, PDF",
    medium: "paper",
    page: { size: "A4", orientation: "landscape" },
    formats: ["pdf"],
    dpi: DEFAULT_DPI,
    bleedMm: BLEED_MM,
    handoff: { noun: "A4 portfolio", paper: null },
  },
  {
    id: "colorway_sheet",
    label: "Colorway sheet",
    meta: "A3, with color names",
    medium: "paper",
    page: { size: "A3", orientation: "landscape" },
    formats: ["pdf"],
    dpi: DEFAULT_DPI,
    bleedMm: BLEED_MM,
    handoff: { noun: "A3 colorway sheet", paper: "250 gsm matte" },
  },
  {
    id: "tech_pack",
    label: "Tech pack",
    meta: "A4, PDF",
    medium: "paper",
    page: { size: "A4", orientation: "portrait" },
    formats: ["pdf"],
    dpi: DEFAULT_DPI,
    bleedMm: 0,
    handoff: { noun: "A4 tech pack", paper: null },
  },
  {
    id: "spec_sheet",
    label: "Spec sheet",
    meta: "A4, PDF",
    medium: "paper",
    page: { size: "A4", orientation: "portrait" },
    formats: ["pdf"],
    dpi: DEFAULT_DPI,
    bleedMm: 0,
    handoff: { noun: "A4 spec sheet", paper: null },
  },
];

/** The preset with this id. Throws for an unknown id (ids come from code, never from students). */
export function presetById(id: PresetId): ExportPreset {
  const preset = EXPORT_PRESETS.find((candidate) => candidate.id === id);
  if (!preset) throw new Error(`Unknown print preset "${id}"`);
  return preset;
}

export function isPresetId(value: string): value is PresetId {
  return EXPORT_PRESETS.some((preset) => preset.id === value);
}

/** The check set a preset runs (§6.1): fabric checks for the fabric sample, paper checks for the rest. */
export function checkSetFor(id: PresetId): PrintMedium {
  return presetById(id).medium;
}

/** The kind of print partner (print_partners.type) that takes this preset's file. */
export function partnerTypeFor(id: PresetId): "textile" | "paper" {
  return presetById(id).medium === "fabric" ? "textile" : "paper";
}

/** A paper preset's trim size in mm, in its orientation; null for the fabric sample. */
export function presetPage(id: PresetId): PageSize | null {
  const { page } = presetById(id);
  return page ? pageSize(page.size, page.orientation) : null;
}

/**
 * A paper preset's export size: the trim, the page with bleed, and both in pixels at the
 * preset's DPI. Null for the fabric sample, whose size comes from the repeat (exportPixels in
 * src/lib/repeat/size.ts).
 */
export function presetExportSize(id: PresetId): {
  trim: PageSize;
  page: PageSize;
  trimPx: { widthPx: number; heightPx: number };
  pagePx: { widthPx: number; heightPx: number };
} | null {
  const preset = presetById(id);
  const trim = presetPage(id);
  if (!trim) return null;
  const page = { widthMm: trim.widthMm + 2 * preset.bleedMm, heightMm: trim.heightMm + 2 * preset.bleedMm };
  return { trim, page, trimPx: pagePixels(trim, preset.dpi), pagePx: pagePixels(page, preset.dpi) };
}

import {
  DEFAULT_DPI,
  DEFAULT_FABRIC_WIDTH_CM,
  exportPixels,
  fittingTileWidths,
  formatTileSize,
  layoutLabel,
  pxToCm,
  type Repeat,
  type RepeatGeometry,
  type RepeatLayout,
  type RepeatSettings,
} from "@/lib/repeat";
import type { Hex } from "@/lib/types";

// The repeat as the Repeat Maker edits it (docs/BRANCH_AI_PLAN.md §4.1), in the engine's
// units: a tile in cm, a DPI, the layout with its custom drop or step, and the motif's scale,
// rotation, spacing and background (the repeats.settings jsonb). Opened from a saved row or
// started blank, and turned back into the row's fields when it is saved.

export interface RepeatDraft {
  motifItemId: string | null;
  layout: RepeatLayout;
  /** Custom step and drop, percent (one of them 0). */
  offsetXPct: number;
  offsetYPct: number;
  tileWidthCm: number;
  tileHeightCm: number;
  dpi: number;
  scale: number;
  rotation: number;
  spacing: number;
  background: Hex;
  fabricWidthCm: number;
}

/**
 * A new repeat: the mockup's half-drop on raw khadi (RepeatMaker.dc.html:115), at 28 cm,
 * the size that fits 44 inch fabric four times (the mockup's own suggestion), 300 DPI, the
 * motif filling 80% of the tile.
 */
export const NEW_DRAFT: RepeatDraft = {
  motifItemId: null,
  layout: "half_drop",
  offsetXPct: 0,
  offsetYPct: 50,
  tileWidthCm: 28,
  tileHeightCm: 28,
  dpi: DEFAULT_DPI,
  scale: 100,
  rotation: 0,
  spacing: 20,
  background: "#E6DCC8",
  fabricWidthCm: DEFAULT_FABRIC_WIDTH_CM,
};

/** The tile sizes the mockup offers as pills (RepeatMaker.dc.html:162). */
export const TILE_SIZE_PILLS = [28, 32, 37.3] as const;

/** DPI choices: draft, the standard and fine detail. */
export const DPI_CHOICES = [150, 300, 600] as const;

export function draftOf(repeat: Repeat): RepeatDraft {
  return {
    motifItemId: repeat.motif_item_id,
    layout: repeat.layout,
    offsetXPct: repeat.offset_x_pct,
    offsetYPct: repeat.offset_y_pct,
    tileWidthCm: repeat.tile_w_cm,
    tileHeightCm: repeat.tile_h_cm,
    dpi: repeat.dpi,
    scale: repeat.settings.scale,
    rotation: repeat.settings.rotation,
    spacing: repeat.settings.spacing,
    background: repeat.settings.background,
    fabricWidthCm: repeat.settings.fabric_width_cm ?? DEFAULT_FABRIC_WIDTH_CM,
  };
}

export function geometryOf(draft: Pick<RepeatDraft, "layout" | "offsetXPct" | "offsetYPct">): RepeatGeometry {
  return { layout: draft.layout, offsetXPct: draft.offsetXPct, offsetYPct: draft.offsetYPct };
}

export function settingsOf(draft: RepeatDraft): RepeatSettings {
  return {
    scale: draft.scale,
    rotation: draft.rotation,
    spacing: draft.spacing,
    background: draft.background,
    fabric_width_cm: draft.fabricWidthCm,
  };
}

/** True when two drafts would save the same repeat. */
export function sameDraft(a: RepeatDraft, b: RepeatDraft): boolean {
  return (Object.keys(a) as (keyof RepeatDraft)[]).every((key) => a[key] === b[key]);
}

/** Choosing a layout: custom starts from a third of a tile's drop; the others need no offsets. */
export function withLayout(draft: RepeatDraft, layout: RepeatLayout): RepeatDraft {
  if (layout === "custom") {
    const keep = draft.layout === "custom";
    return { ...draft, layout, offsetYPct: keep ? draft.offsetYPct : 33, offsetXPct: keep ? draft.offsetXPct : 0 };
  }
  return { ...draft, layout, offsetXPct: layout === "brick" ? 50 : 0, offsetYPct: layout === "half_drop" ? 50 : 0 };
}

/** A tile size pill: square tiles keep square, others keep their shape. */
export function withTileWidth(draft: RepeatDraft, widthCm: number, keepShape = true): RepeatDraft {
  const ratio = draft.tileWidthCm > 0 ? draft.tileHeightCm / draft.tileWidthCm : 1;
  return { ...draft, tileWidthCm: widthCm, tileHeightCm: keepShape ? round1(widthCm * ratio) : draft.tileHeightCm };
}

/** The pills to show: the mockup's three, plus the sizes that fit this fabric whole, each once, smallest first. */
export function tileSizeChoices(draft: Pick<RepeatDraft, "tileWidthCm" | "fabricWidthCm">): number[] {
  const fitting = fittingTileWidths(draft.fabricWidthCm, draft.tileWidthCm);
  const all = [...TILE_SIZE_PILLS, ...fitting].map(round1);
  return [...new Set(all)].sort((a, b) => a - b).slice(0, 5);
}

/** "Repeat tile 28 x 28 cm  |  Half-drop" (RepeatMaker.dc.html:68). */
export function tileLine(draft: RepeatDraft): string {
  return `Repeat tile ${formatTileSize(draft.tileWidthCm, draft.tileHeightCm)}  |  ${layoutLabel(draft.layout)}`;
}

/** The tile's title in the Swatchbook: "Repeat tile, half-drop, 28 x 28 cm, 300 DPI". */
export function tileTitle(draft: RepeatDraft): string {
  return `Repeat tile, ${layoutLabel(draft.layout).toLowerCase()}, ${formatTileSize(draft.tileWidthCm, draft.tileHeightCm)}, ${draft.dpi} DPI`;
}

/** The export's pixel sizes for the draft. */
export function draftPixels(draft: RepeatDraft) {
  return exportPixels({ ...geometryOf(draft), tileWidthCm: draft.tileWidthCm, tileHeightCm: draft.tileHeightCm, dpi: draft.dpi });
}

/** A file name from the draft: "repeat-half-drop-28x28cm-300dpi.png". */
export function repeatFileName(draft: RepeatDraft, what: "tile" | "block" | "length", extension: string): string {
  const size = `${round1(draft.tileWidthCm)}x${round1(draft.tileHeightCm)}cm`;
  const layout = draft.layout.replace("_", "-");
  const kind = what === "length" ? "fabric" : what === "block" ? "block" : "tile";
  return `repeat-${kind}-${layout}-${size}-${draft.dpi}dpi.${extension}`;
}

/** The tile size a picture has at the DPI, in cm: a 3307 px wide file is 28 cm at 300 DPI. */
export function naturalCm(px: number, dpi: number): number {
  return round1(pxToCm(px, dpi));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

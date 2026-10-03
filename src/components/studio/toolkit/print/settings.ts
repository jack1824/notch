import type { PrintFileOption } from "@/lib/data/print";
import type { PrintMethod } from "@/lib/preflight";
import { presetById, type FabricHandoff, type Orientation, type PaperHandoff, type PresetId } from "@/lib/print";
import {
  DEFAULT_DPI,
  DEFAULT_FABRIC_WIDTH_CM,
  exportPixels,
  pxToCm,
  type ExportPixels,
  type RepeatGeometry,
  type RepeatLayout,
} from "@/lib/repeat";
import type { RasterFormat } from "./encode/raster";
import { defaultPaperLayout, type PaperLayoutId } from "./paper-layout";

// What the student sets in Print Studio (docs/SCREENS.md §26), apart from the file and the
// preset, and what follows from it: the fabric sample's real size, layout, fabric, DPI, file
// type and print method; the paper print's layout, orientation, bleed and caption; and the
// details the prefilled message needs (fabric, length, copies, paper). Pure, so the export,
// the checks and the message are worked out the same way everywhere (tested).

export interface FabricSettings {
  tileWidthCm: number;
  tileHeightCm: number;
  layout: RepeatLayout;
  offsetXPct: number;
  offsetYPct: number;
  fabricWidthCm: number;
  dpi: number;
  format: RasterFormat;
  method: PrintMethod;
  /** Screens available, for screen printing (§6.1: default 8). */
  screens: number;
}

export interface PaperSettings {
  layout: PaperLayoutId;
  orientation: Orientation;
  bleedMm: number;
  caption: boolean;
}

export interface HandoffDetails {
  /** The base cloth, e.g. "cotton khadi"; empty leaves the message's placeholder. */
  fabric: string;
  lengthM: number;
  copies: number;
  /** The paper stock, e.g. "250 gsm matte"; empty uses the preset's suggestion or a placeholder. */
  paper: string;
}

export const NEW_DETAILS: HandoffDetails = { fabric: "", lengthM: 1, copies: 1, paper: "" };

/** The preset lines that would say more than Print Studio makes (it prints one sheet, not the whole project). */
export function presetMeta(id: PresetId): string {
  return id === "a4_portfolio" ? "A4 landscape, PDF" : presetById(id).meta;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * A file's fabric settings: a Repeat Maker tile keeps its repeat's size, layout, fabric and
 * DPI; any other file starts at its own size at 300 DPI, repeated straight.
 */
export function fabricDefaults(file: Pick<PrintFileOption, "width" | "height" | "repeat">): FabricSettings {
  const base = { format: "png" as const, method: "digital" as const, screens: 8 };
  if (file.repeat) {
    return {
      ...base,
      tileWidthCm: file.repeat.tileWidthCm,
      tileHeightCm: file.repeat.tileHeightCm,
      layout: file.repeat.layout,
      offsetXPct: file.repeat.offsetXPct,
      offsetYPct: file.repeat.offsetYPct,
      fabricWidthCm: file.repeat.fabricWidthCm,
      dpi: file.repeat.dpi,
    };
  }
  // Exactly the file's own size at 300 DPI (1200 px is 10.16 cm), so its pixels go out as
  // they are, never resampled; the screen rounds it for display only.
  const known = file.width > 0 && file.height > 0;
  return {
    ...base,
    tileWidthCm: known ? pxToCm(file.width, DEFAULT_DPI) : 28,
    tileHeightCm: known ? pxToCm(file.height, DEFAULT_DPI) : 28,
    layout: "straight",
    offsetXPct: 0,
    offsetYPct: 0,
    fabricWidthCm: DEFAULT_FABRIC_WIDTH_CM,
    dpi: DEFAULT_DPI,
  };
}

/** A new tile width, the height following the file's shape exactly (it shows to a millimetre). */
export function withFabricWidth(settings: FabricSettings, widthCm: number): FabricSettings {
  const ratio = settings.tileWidthCm > 0 ? settings.tileHeightCm / settings.tileWidthCm : 1;
  return { ...settings, tileWidthCm: widthCm, tileHeightCm: widthCm * ratio };
}

export function paperDefaults(preset: PresetId): PaperSettings {
  const { page } = presetById(preset);
  return { layout: defaultPaperLayout(preset), orientation: page?.orientation ?? "landscape", bleedMm: 0, caption: true };
}

export function fabricGeometry(settings: FabricSettings): RepeatGeometry {
  return { layout: settings.layout, offsetXPct: settings.offsetXPct, offsetYPct: settings.offsetYPct };
}

export interface FabricExport {
  /** The tile at the export's pixels. */
  tile: ExportPixels;
  /** The file: the straight-repeat block when the layout drops or steps (any printer can set it), else the tile. */
  widthPx: number;
  heightPx: number;
  widthCm: number;
  heightCm: number;
  /** True when the file is a block of several tiles that repeats straight. */
  block: boolean;
}

export function fabricExport(settings: FabricSettings): FabricExport {
  const tile = exportPixels({
    ...fabricGeometry(settings),
    tileWidthCm: settings.tileWidthCm,
    tileHeightCm: settings.tileHeightCm,
    dpi: settings.dpi,
  });
  if (settings.layout !== "straight" && tile.block) {
    return {
      tile,
      widthPx: tile.block.widthPx,
      heightPx: tile.block.heightPx,
      widthCm: tile.block.widthCm,
      heightCm: tile.block.heightCm,
      block: true,
    };
  }
  return {
    tile,
    widthPx: tile.widthPx,
    heightPx: tile.heightPx,
    widthCm: settings.tileWidthCm,
    heightCm: settings.tileHeightCm,
    block: false,
  };
}

/**
 * The fabric message (src/lib/print/handoff.ts): a block is sent as a straight repeat of its own
 * size, naming the tile and layout it holds.
 */
export function fabricHandoffSpec(
  settings: FabricSettings,
  details: HandoffDetails,
  studentName: string,
  colorCount: number | null,
): FabricHandoff {
  const file = fabricExport(settings);
  return {
    medium: "fabric",
    studentName,
    quantityM: details.lengthM,
    fabric: details.fabric,
    fabricWidthCm: settings.fabricWidthCm,
    method: settings.method,
    colorCount,
    tileWidthCm: file.widthCm,
    tileHeightCm: file.heightCm,
    layout: file.block ? "straight" : settings.layout,
    blockOf: file.block
      ? {
          tileWidthCm: settings.tileWidthCm,
          tileHeightCm: settings.tileHeightCm,
          layout: settings.layout,
          offsetXPct: settings.offsetXPct,
          offsetYPct: settings.offsetYPct,
        }
      : null,
    offsetXPct: settings.offsetXPct,
    offsetYPct: settings.offsetYPct,
    fileType: settings.format,
    dpi: settings.dpi,
    colorMode: "rgb",
  };
}

export function paperHandoffSpec(
  preset: PresetId,
  settings: PaperSettings,
  details: HandoffDetails,
  studentName: string,
): PaperHandoff {
  return {
    medium: "paper",
    preset,
    studentName,
    copies: details.copies,
    paper: details.paper || null,
    orientation: settings.orientation,
    bleedMm: settings.bleedMm,
  };
}

/** "fabric-sample-test-checker-56x28cm-300dpi.png", "a3-jury-board-monsoon.pdf". */
export function printFileName(preset: PresetId, label: string, extension: string, fabric?: FabricExport, dpi?: number): string {
  const slug = (text: string) =>
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "print";
  const size = fabric ? `-${round1(fabric.widthCm)}x${round1(fabric.heightCm)}cm-${dpi}dpi` : "";
  return `${slug(presetById(preset).label)}-${slug(label)}${size}.${extension}`;
}

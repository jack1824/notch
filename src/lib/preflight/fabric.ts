import type { EdgeCheckResult, SeamId } from "../repeat/edges";
import {
  DEFAULT_FABRIC_WIDTH_CM,
  fabricFit,
  fabricWidthLabel,
  formatTilesAcross,
} from "../repeat/fit";
import { cmToPx, DEFAULT_DPI, effectiveDpi, exportPixels, formatCm, formatTileSize } from "../repeat/size";
import type { RepeatGeometry } from "../repeat/types";
import type { PreflightCheck } from "./types";

// The fabric print checks (docs/BRANCH_AI_PLAN.md §6.1, "Fabric prints"), each a pure
// function of plain data, run together by fabricPreflight in the plan's order. Copy comes
// from the mockups where they have it (RepeatMaker.dc.html:140-146, PrintStudio.dc.html:99-102)
// and follows CLAUDE.md elsewhere: plain, sentence case, says what to do.
//
// Differences from the mockups, following the plan and docs/SCREENS.md: "Colour mode" is
// "Color mode"; the PrintStudio mockup's single "Format" line is two checks (file type and
// color mode, as in the RepeatMaker mockup and the plan); the plan's screen-print colors and
// tile-cropped checks, which no mockup draws, are added; the RepeatMaker mockup's file type
// line ("Printers reject JPEG less often, but PNG keeps edges sharp") is rewritten, since
// the plan warns on JPEG.

/** Below this effective DPI the print looks blurry (§6.1: error). */
export const MIN_DPI = 150;
/** The standard for fashion prints (§6.1: 150–299 is a warning, 300 and up is ok). */
export const STANDARD_DPI = 300;
/** Screens a screen print may use before the color check warns (§6.1: "default 8"). */
export const DEFAULT_SCREENS = 8;

// ---------------------------------------------------------------------------------------
// Seamless edges
// ---------------------------------------------------------------------------------------

export interface SeamlessEdgesInput {
  /** The pixel edge check (checkEdges in src/lib/repeat/edges.ts), or null when the file's pixels could not be read. */
  edges: EdgeCheckResult | null;
  /** The tile size, to say how often a broken join repeats ("every 32 cm"). */
  tileWidthCm?: number;
  tileHeightCm?: number;
}

const SEAM_NAMES: Record<SeamId, string> = {
  left_right: "left and right edges",
  top_bottom: "top and bottom edges",
};

/** Seamless edges (§6.1): error when the edges do not continue each other in the chosen layout. */
export function checkSeamlessEdges({ edges, tileWidthCm, tileHeightCm }: SeamlessEdgesInput): PreflightCheck {
  const title = "Seamless edges";
  if (!edges) {
    return {
      id: "seamless_edges",
      status: "warning",
      title,
      message: "The edges were not checked, because Notch could not read this file's pixels. Upload it as a PNG to check them.",
      detail: { checked: false },
    };
  }
  const detail = {
    checked: true,
    score: edges.score,
    peak: edges.peak,
    seams: edges.seams.map((seam) => ({
      seam: seam.seam,
      status: seam.status,
      meanMismatch: seam.meanMismatch,
      detailMismatch: seam.detailMismatch,
      toneMismatch: seam.toneMismatch,
      peakMismatch: seam.peakMismatch,
      shiftPx: seam.shiftPx,
      mismatches: seam.mismatches.map(({ from, to, peakDeltaE }) => ({ from, to, peakDeltaE })),
    })),
    worst: edges.worst.map(({ seam, position, deltaE, x, y, partnerX, partnerY }) => ({
      seam,
      position,
      deltaE,
      x,
      y,
      partnerX,
      partnerY,
    })),
  };

  if (edges.status === "pass") {
    return {
      id: "seamless_edges",
      status: "pass",
      title,
      message: "All four edges line up. The repeat will print without visible joins.",
      detail,
    };
  }

  const bad = edges.seams.filter((seam) => seam.status === edges.status).map((seam) => seam.seam);
  if (edges.status === "error") {
    let message: string;
    if (bad.length === 1) {
      const [seam] = bad;
      const every = seam === "left_right" ? tileWidthCm : tileHeightCm;
      const where =
        every && every > 0
          ? `a join will show every ${formatCm(every)} cm ${seam === "left_right" ? "across" : "down"} the fabric`
          : "every join will show on the fabric";
      message = `The ${SEAM_NAMES[seam]} do not line up, so ${where}. Fix the motif where it crosses that edge.`;
    } else {
      message = "The edges do not line up on any side, so every join will show on the fabric. Fix the motif where it crosses the edges.";
    }
    return { id: "seamless_edges", status: "error", title, message, detail };
  }

  const message =
    bad.length === 1
      ? `The ${SEAM_NAMES[bad[0]]} nearly line up, but a faint join may show. Check the marked part of the edge.`
      : "The edges nearly line up, but faint joins may show. Check the marked parts of the edges.";
  return { id: "seamless_edges", status: "warning", title, message, detail };
}

// ---------------------------------------------------------------------------------------
// Resolution at print size
// ---------------------------------------------------------------------------------------

/**
 * Where the pixels come from. A vector motif (SVG) is sharp at any size, so the export DPI
 * decides. A raster source is the motif image at the size it prints inside the tile (Repeat
 * Maker), or the whole tile file (a file uploaded to Print Studio).
 */
export type ResolutionSource =
  | { kind: "vector" }
  | {
      kind: "raster";
      /** "motif": an image placed in the tile; "file": the tile file itself. */
      role: "motif" | "file";
      widthPx: number;
      heightPx: number;
      /** The size it prints at, in cm. */
      printWidthCm: number;
      printHeightCm: number;
    };

export interface ResolutionInput {
  source: ResolutionSource;
  tileWidthCm: number;
  tileHeightCm: number;
  /** The export's DPI. Default 300. */
  exportDpi?: number;
  /**
   * The repeat's layout, so the pixel size named is the file's (exportPixels: a half-drop
   * tile gets an even height). Default straight.
   */
  geometry?: RepeatGeometry;
}

/**
 * Resolution at print size (§6.1): effective DPI = pixels / (cm / 2.54), the lower of the two
 * axes and of the export DPI, rounded to a whole DPI. Below 150 error, 150–299 warning, 300
 * and up pass. Rounding first means a 28 cm tile of 3307 px (299.97 DPI) passes, as the mockup
 * shows (PrintStudio.dc.html:100). The pass line names the export's DPI and the file's real
 * pixel size; when the motif has less detail than that (a 300 DPI motif exported at 600), it
 * says so.
 */
export function checkResolution({
  source,
  tileWidthCm,
  tileHeightCm,
  exportDpi = DEFAULT_DPI,
  geometry = { layout: "straight" },
}: ResolutionInput): PreflightCheck {
  const title = "Resolution at print size";
  const sized = (value: number) => Number.isFinite(value) && value > 0;
  if (
    !sized(tileWidthCm) ||
    !sized(tileHeightCm) ||
    !sized(exportDpi) ||
    (source.kind === "raster" &&
      ![source.widthPx, source.heightPx, source.printWidthCm, source.printHeightCm].every(sized))
  ) {
    return {
      id: "resolution",
      status: "warning",
      title,
      message: "Set the tile size and the image size to check the resolution.",
      detail: { effectiveDpi: null },
    };
  }
  const tileSize = sizeText(tileWidthCm, tileHeightCm);
  const exportPx = exportPixels({ ...geometry, tileWidthCm, tileHeightCm, dpi: exportDpi });
  const sourceDpi =
    source.kind === "vector"
      ? Infinity
      : Math.min(effectiveDpi(source.widthPx, source.printWidthCm), effectiveDpi(source.heightPx, source.printHeightCm));
  const dpi = Math.round(Math.min(sourceDpi, exportDpi));
  // The source limits it when it has no more DPI than the export (raising the export DPI would not help).
  const limitedBy = Math.round(sourceDpi) <= Math.round(exportDpi) ? "source" : "export";
  const detail = {
    effectiveDpi: dpi,
    exportDpi,
    limitedBy,
    sourceDpi: Number.isFinite(sourceDpi) ? Math.round(sourceDpi) : null,
    exportWidthPx: exportPx.widthPx,
    exportHeightPx: exportPx.heightPx,
  };

  if (dpi >= STANDARD_DPI) {
    const file = `${tileSize} at ${formatDpi(exportDpi)} DPI, ${exportPx.widthPx} x ${exportPx.heightPx} px.`;
    const what = source.kind === "raster" && source.role === "motif" ? "motif" : "file";
    return {
      id: "resolution",
      status: "pass",
      title,
      message:
        dpi < Math.round(exportDpi)
          ? `${file} The ${what} has ${dpi} DPI of detail, standard for fashion prints.`
          : `${file} Standard for fashion prints.`,
      detail,
    };
  }

  const status = dpi < MIN_DPI ? "error" : "warning";
  if (limitedBy === "export") {
    return {
      id: "resolution",
      status,
      title,
      message:
        status === "error"
          ? `Exporting at ${dpi} DPI will print blurry. Export at ${STANDARD_DPI} DPI, the standard for fashion prints.`
          : `Exporting at ${dpi} DPI looks fine from a distance but soft up close. Export at ${STANDARD_DPI} DPI, the standard for fashion prints.`,
      detail,
      fix: { id: "export_at_dpi", label: `Export at ${STANDARD_DPI} DPI`, value: STANDARD_DPI },
    };
  }

  // The source is short of pixels. Say how many it needs for 300 DPI (and 150 when it is an error).
  const raster = source as Extract<ResolutionSource, { kind: "raster" }>;
  const need = (target: number) =>
    `${cmToPx(raster.printWidthCm, target)} x ${cmToPx(raster.printHeightCm, target)} px`;
  const printSize = sizeText(raster.printWidthCm, raster.printHeightCm);
  let message: string;
  if (raster.role === "motif") {
    message =
      status === "error"
        ? `The motif is only ${dpi} DPI at ${printSize}, so it will print blurry. Use a motif file of at least ${need(MIN_DPI)} (${MIN_DPI} DPI), or ${need(STANDARD_DPI)} for ${STANDARD_DPI} DPI, or scale the motif down.`
        : `The motif is ${dpi} DPI at ${printSize}. It will look soft up close; use a motif file of at least ${need(STANDARD_DPI)}, or scale the motif down.`;
  } else {
    message =
      status === "error"
        ? `This file is only ${dpi} DPI at ${printSize}, so it will print blurry. Use a file of at least ${need(MIN_DPI)} (${MIN_DPI} DPI), or ${need(STANDARD_DPI)} for ${STANDARD_DPI} DPI.`
        : `This file is ${dpi} DPI at ${printSize}. It will look soft up close; use a file of at least ${need(STANDARD_DPI)} for ${STANDARD_DPI} DPI, or print it smaller.`;
  }
  return { id: "resolution", status, title, message, detail };
}

// ---------------------------------------------------------------------------------------
// Fabric width fit
// ---------------------------------------------------------------------------------------

export interface FabricWidthInput {
  tileWidthCm: number;
  /** Default 112 (44 inch), the mockup's fabric. */
  fabricWidthCm?: number;
}

/**
 * Fabric width fit (§6.1): a warning when the tile leaves a cut-off tile over 2% of the
 * width (fabricFit in src/lib/repeat/fit.ts), including a last tile that falls just short of
 * a whole one, which the mockup lets pass. Copy from RepeatMaker.dc.html:143-144.
 */
export function checkFabricWidth({ tileWidthCm, fabricWidthCm = DEFAULT_FABRIC_WIDTH_CM }: FabricWidthInput): PreflightCheck {
  const fabric = fabricWidthLabel(fabricWidthCm);
  const fit = fabricFit(fabricWidthCm, tileWidthCm);
  if (!fit) {
    return {
      id: "fabric_width",
      status: "warning",
      title: `Fit on ${fabric} fabric`,
      message: "Set a tile width and a fabric width to check how the tiles fit.",
      detail: { fabricWidthCm, tileWidthCm },
    };
  }
  const width = formatCm(fabricWidthCm);
  const detail = {
    fabricWidthCm,
    tileWidthCm,
    tilesAcross: Math.round(fit.tilesAcross * 1000) / 1000,
    fullTiles: fit.fullTiles,
    partialCm: Math.round(fit.partialCm * 10) / 10,
    kind: fit.kind,
    suggestions: fit.suggestions,
  };

  if (fit.fits) {
    // A leftover under half a cm reads as none, as the mockup says for 37.3 cm (0.1 cm over).
    const tiles = `${fit.fullTiles} full ${plural(fit.fullTiles, "tile")} across ${width} cm`;
    const message =
      fit.kind === "leftover" && Math.round(fit.partialCm) > 0
        ? `${tiles}, with ${formatCm(fit.partialCm)} cm left at the edge.`
        : `${tiles}, no cut-off tile at the edge.`;
    return { id: "fabric_width", status: "pass", title: `Fits ${fabric} fabric`, message, detail };
  }

  const options = fit.suggestions.map((cm) => `${formatCm(cm)} cm`).join(" or ");
  const message =
    fit.fullTiles === 0
      ? `The ${formatCm(tileWidthCm)} cm tile is wider than the ${width} cm fabric, so part of every tile is cut off. Try ${options} for full tiles.`
      : `The fabric fits ${formatTilesAcross(fit.tilesAcross)} tiles, leaving a ${Math.round(fit.partialCm)} cm cut-off. Try ${options} for full tiles.`;
  const [nearest] = fit.suggestions;
  return {
    id: "fabric_width",
    status: "warning",
    title: `Partial tile on ${fabric} fabric`,
    message,
    detail,
    fix: { id: "set_tile_width", label: `Use ${formatCm(nearest)} cm tiles`, value: nearest },
  };
}

// ---------------------------------------------------------------------------------------
// File format
// ---------------------------------------------------------------------------------------

/** "image/jpeg", ".JPG", "jpeg" → "jpeg"; "tif" → "tiff". Unknown types come back lowercased. */
export function normalizeFileType(fileType: string): string {
  const type = fileType.trim().toLowerCase().replace(/^image\//, "").replace(/^application\//, "").replace(/^\./, "");
  if (type === "jpg" || type === "pjpeg") return "jpeg";
  if (type === "tif") return "tiff";
  if (type === "svg+xml") return "svg";
  return type;
}

const TYPE_NAMES: Record<string, string> = { png: "PNG", tiff: "TIFF", jpeg: "JPEG", svg: "SVG", pdf: "PDF", webp: "WebP", gif: "GIF", avif: "AVIF", heic: "HEIC" };

export function fileTypeName(fileType: string): string {
  const type = normalizeFileType(fileType);
  return TYPE_NAMES[type] ?? type.toUpperCase();
}

/** File format (§6.1): PNG or TIFF pass; JPEG and anything else warn. */
export function checkFileFormat(fileType: string): PreflightCheck {
  const type = normalizeFileType(fileType);
  const name = fileTypeName(fileType);
  const title = "File type";
  if (type === "png" || type === "tiff") {
    return {
      id: "file_format",
      status: "pass",
      title,
      message: `${name} keeps every edge sharp, and printers accept PNG and TIFF.`,
      detail: { fileType: type },
    };
  }
  const message =
    type === "jpeg"
      ? "JPEG blurs fine lines and can leave blocky marks along the joins. Save it as PNG or TIFF."
      : `Print shops may not open ${name} files. Save it as PNG or TIFF.`;
  return {
    id: "file_format",
    status: "warning",
    title,
    message,
    detail: { fileType: type },
    fix: { id: "export_png", label: "Export as PNG" },
  };
}

// ---------------------------------------------------------------------------------------
// Color mode
// ---------------------------------------------------------------------------------------

export type ColorMode = "rgb" | "cmyk" | "grayscale";

/** Color mode (§6.1): always a note. RGB is right for digital textile printing; mills may ask for CMYK. */
export function checkColorMode(colorMode: ColorMode = "rgb"): PreflightCheck {
  const messages: Record<ColorMode, string> = {
    rgb: "RGB for digital textile printing. Ask the mill if they need CMYK.",
    cmyk: "This file is CMYK. Digital textile printers usually work in RGB, so ask the printer which they want.",
    grayscale: "This file is grayscale, so it prints in one color. Export it in RGB if the design has color.",
  };
  return { id: "color_mode", status: "info", title: "Color mode", message: messages[colorMode], detail: { colorMode } };
}

// ---------------------------------------------------------------------------------------
// Screen-print colors
// ---------------------------------------------------------------------------------------

export type PrintMethod = "digital" | "screen";

export interface ScreenColorsInput {
  method: PrintMethod;
  /** Distinct colors after quantization (countPrintColors in colors.ts, or Colorway Studio's count). Null when not counted. */
  colorCount: number | null;
  /** Screens available. Default 8 (§6.1). */
  screens?: number;
}

/** Screen-print colors (§6.1): a warning when a screen print has more colors than screens. */
export function checkScreenColors({ method, colorCount, screens = DEFAULT_SCREENS }: ScreenColorsInput): PreflightCheck {
  const title = "Screen-print colors";
  const detail = { method, colorCount, screens };
  if (method === "digital") {
    return { id: "screen_colors", status: "pass", title, message: "Digital printing has no limit on colors.", detail };
  }
  if (colorCount === null || !Number.isFinite(colorCount)) {
    return {
      id: "screen_colors",
      status: "info",
      title,
      message: "The colors are not counted yet. Count them in Colorway Studio before you book screens.",
      detail,
    };
  }
  if (colorCount <= screens) {
    return {
      id: "screen_colors",
      status: "pass",
      title,
      message: `${colorCount} ${plural(colorCount, "color")}, within your ${screens} ${plural(screens, "screen")}.`,
      detail,
    };
  }
  return {
    id: "screen_colors",
    status: "warning",
    title,
    message: `This print has ${colorCount} colors but you have ${screens} ${plural(screens, "screen")}. Merge similar colors in Colorway Studio, or plan for ${colorCount} screens.`,
    detail,
  };
}

// ---------------------------------------------------------------------------------------
// Tile cropped to repeat
// ---------------------------------------------------------------------------------------

/** What is known about the tile file's pixels: analyzeTileFile in src/lib/repeat/tile.ts returns this shape. */
export interface TileFileFacts {
  widthPx: number;
  heightPx: number;
  transparentEdgePx?: { top: number; right: number; bottom: number; left: number };
  repeatsAcross?: number;
  repeatsDown?: number;
}

export interface TileCroppedInput {
  /** True for Repeat Maker's own "tile only" export, which holds one repeat by construction. */
  fromRepeatMaker?: boolean;
  /** The file's pixel facts, or null when its pixels could not be read. */
  file: TileFileFacts | null;
  /** One repeat's size in px when known (exportPixels in src/lib/repeat/size.ts: the tile, or its block). */
  expectedPx?: { widthPx: number; heightPx: number } | null;
  /**
   * The size of one repeat as the file holds it, in cm: the tile, or its straight-repeat block
   * when the file is the block (a half-drop block is two tiles wide). Used for the shape check.
   */
  repeatWidthCm: number;
  repeatHeightCm: number;
}

/**
 * Tile cropped to repeat (§6.1): the file holds exactly one repeat with no margins. In order:
 *
 * - an empty file is an error;
 * - identical copies (a 2 x 2 preview) are a warning, not the plan's error: a check, a
 *   gingham or a polka-dot grid is the same in pixels, and prints correctly as long as the
 *   size entered is the whole file's. Only a preview entered at one copy's size prints at the
 *   wrong scale, so the message asks which it is;
 * - a size or shape that is not one repeat is an error;
 * - transparent edges on a file of the right size are part of the design, a spaced motif with
 *   the base cloth showing between, so they get a note, not an error (cropping them would
 *   change the repeat). When the expected pixel size is unknown (a file uploaded to Print
 *   Studio), they could also be a margin, so they get a warning that says how to tell.
 *
 * Repeat Maker's own export passes: it is one repeat by construction.
 */
export function checkTileCropped(input: TileCroppedInput): PreflightCheck {
  const title = "Tile cropped to one repeat";
  const result = (status: PreflightCheck["status"], message: string, detail: PreflightCheck["detail"]): PreflightCheck => ({
    id: "tile_cropped",
    status,
    title,
    message,
    detail,
  });

  if (input.fromRepeatMaker) {
    return result("pass", "Repeat Maker exports exactly one repeat, with no margins.", { checked: true, fromRepeatMaker: true });
  }
  const { file } = input;
  if (!file) {
    return result(
      "warning",
      "The tile was not checked, because Notch could not read this file's pixels. Upload it as a PNG to check it.",
      { checked: false },
    );
  }
  const detail = { checked: true, widthPx: file.widthPx, heightPx: file.heightPx };

  const edges = file.transparentEdgePx;
  if (edges && edges.top >= file.heightPx) {
    return result("error", "Every pixel in this file is transparent. Export the tile again.", { ...detail, transparent: true });
  }

  const across = file.repeatsAcross ?? 1;
  const down = file.repeatsDown ?? 1;
  const { repeatWidthCm, repeatHeightCm } = input;
  if (across * down > 1) {
    const copies = `This file holds ${across * down} identical copies of the design (${across} across, ${down} down).`;
    const sized = repeatWidthCm > 0 && repeatHeightCm > 0;
    return result(
      "warning",
      sized
        ? `${copies} If ${formatTileSize(repeatWidthCm, repeatHeightCm)} is the size of one copy, crop the file to a single tile. If it is the size of the whole file, it prints as it is.`
        : `${copies} If you saved a preview, crop it to a single tile. A design that repeats on its own, like a check, prints as it is.`,
      { ...detail, repeatsAcross: across, repeatsDown: down },
    );
  }

  const expected = input.expectedPx;
  if (expected && (Math.abs(file.widthPx - expected.widthPx) > 1 || Math.abs(file.heightPx - expected.heightPx) > 1)) {
    return result(
      "error",
      `The file is ${file.widthPx} x ${file.heightPx} px, but one repeat is ${expected.widthPx} x ${expected.heightPx} px. Crop it to one tile, or export the tile again.`,
      { ...detail, expectedWidthPx: expected.widthPx, expectedHeightPx: expected.heightPx },
    );
  }

  // Without an expected size, the file must at least have the repeat's shape (within 1%, or a pixel of rounding).
  if (repeatWidthCm > 0 && repeatHeightCm > 0) {
    const shapedHeight = (file.widthPx * repeatHeightCm) / repeatWidthCm;
    if (Math.abs(shapedHeight - file.heightPx) > Math.max(1, file.heightPx * 0.01)) {
      return result(
        "error",
        `The file is ${file.widthPx} x ${file.heightPx} px, which is not the shape of a ${formatTileSize(repeatWidthCm, repeatHeightCm)} repeat. Crop it to one repeat, or check the tile size.`,
        detail,
      );
    }
  }

  const border = edges ? Math.max(edges.top, edges.right, edges.bottom, edges.left) : 0;
  if (edges && border > 0) {
    const transparentDetail = { ...detail, transparentEdgePx: edges };
    if (expected) {
      return result(
        "info",
        "The file holds exactly one repeat. Its transparent areas print as the base cloth, with no ink.",
        transparentDetail,
      );
    }
    return result(
      "warning",
      `The file has up to ${border} px of transparent space at its edges, which prints as the base cloth between motifs. Keep it if the spacing is part of the design. If not, crop the file to one repeat.`,
      transparentDetail,
    );
  }

  return result("pass", "The file holds exactly one repeat, with no margins.", detail);
}

// ---------------------------------------------------------------------------------------
// All fabric checks
// ---------------------------------------------------------------------------------------

export interface FabricPreflightInput {
  tileWidthCm: number;
  tileHeightCm: number;
  /** checkEdges' result, or null when the pixels could not be read. */
  edges: EdgeCheckResult | null;
  source: ResolutionSource;
  /** Default 300. */
  exportDpi?: number;
  /** Default 112 cm (44 inch). */
  fabricWidthCm?: number;
  /** The file being sent: "png", "image/tiff", ".jpg"... */
  fileType: string;
  /** Default RGB. */
  colorMode?: ColorMode;
  /** Default digital. */
  printMethod?: PrintMethod;
  colorCount?: number | null;
  /** Default 8. */
  screens?: number;
  /** The repeat's layout, for the export's pixel size (see checkResolution). Default straight. */
  geometry?: RepeatGeometry;
  /** See checkTileCropped. */
  fromRepeatMaker?: boolean;
  tileFile?: TileFileFacts | null;
  expectedTilePx?: { widthPx: number; heightPx: number } | null;
  /** When the file is the straight-repeat block, its size in cm (default: the tile). */
  fileRepeatCm?: { widthCm: number; heightCm: number } | null;
}

/** The seven fabric checks, in the plan's order. */
export function fabricPreflight(input: FabricPreflightInput): PreflightCheck[] {
  const { tileWidthCm, tileHeightCm } = input;
  return [
    checkSeamlessEdges({ edges: input.edges, tileWidthCm, tileHeightCm }),
    checkResolution({ source: input.source, tileWidthCm, tileHeightCm, exportDpi: input.exportDpi, geometry: input.geometry }),
    checkFabricWidth({ tileWidthCm, fabricWidthCm: input.fabricWidthCm }),
    checkFileFormat(input.fileType),
    checkColorMode(input.colorMode),
    checkScreenColors({ method: input.printMethod ?? "digital", colorCount: input.colorCount ?? null, screens: input.screens }),
    checkTileCropped({
      fromRepeatMaker: input.fromRepeatMaker,
      file: input.tileFile ?? null,
      expectedPx: input.expectedTilePx,
      repeatWidthCm: input.fileRepeatCm?.widthCm ?? tileWidthCm,
      repeatHeightCm: input.fileRepeatCm?.heightCm ?? tileHeightCm,
    }),
  ];
}

/** "32 cm" for a square, "32 x 40 cm" otherwise (the mockup's "32 cm at 300 DPI"). */
function sizeText(widthCm: number, heightCm: number): string {
  return Math.abs(widthCm - heightCm) < 0.05 ? `${formatCm(widthCm)} cm` : formatTileSize(widthCm, heightCm);
}

/** 300 → "300"; a fractional DPI keeps one decimal. */
function formatDpi(dpi: number): string {
  return String(Math.round(dpi * 10) / 10);
}

function plural(count: number, word: string): string {
  return count === 1 ? word : `${word}s`;
}

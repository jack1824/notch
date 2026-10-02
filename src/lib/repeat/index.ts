// The Repeat Maker engine (docs/BRANCH_AI_PLAN.md §4.1, docs/SCREENS.md §15, milestone N2):
// pure functions the UI calls for the live preview, the print check and the real-size export.
//
//   placeTiles         where every tile goes to cover an area, per layout (layout.ts)
//   motifCopies        where to draw a motif in one tile so it wraps seamlessly (layout.ts)
//   exportPixels       real-size pixel sizes at a DPI, and the straight-repeat block (size.ts)
//   validateRepeatSpec plain-language problems with the settings (size.ts)
//   canvasLimitsFor    the student's browser canvas limits, for the two above (size.ts)
//   fabricFit          how a tile width fits a fabric width (fit.ts)
//   checkEdges         the pixel edge check for the chosen layout (edges.ts)
//   analyzeTileFile    transparent borders and repeated copies in a tile file (tile.ts)
//
// The print check turns these results into student-facing checks in src/lib/preflight.

export * from "./types";
export {
  REPEAT_LAYOUTS,
  DEFAULT_MAX_TILES,
  layoutLabel,
  layoutShift,
  motifCopies,
  placeTiles,
  straightBlock,
  tileFlips,
  type LayoutOption,
  type MotifCopiesInput,
  type PlacedTile,
  type Rect,
  type TileGrid,
  type TileGridInput,
} from "./layout";
export {
  CANVAS_LIMITS,
  CM_PER_INCH,
  DEFAULT_DPI,
  canvasLimitsFor,
  cmToInches,
  cmToPx,
  effectiveDpi,
  exportPixels,
  fitsCanvas,
  formatCm,
  formatTileSize,
  inchesToCm,
  previewPxPerCm,
  pxToCm,
  validateRepeatSpec,
  type CanvasLimits,
  type ExportPixels,
  type RepeatSize,
} from "./size";
export {
  DEFAULT_FABRIC_WIDTH_CM,
  FABRIC_WIDTHS,
  FIT_TOLERANCE,
  fabricFit,
  fabricWidthLabel,
  fittingTileWidths,
  formatTilesAcross,
  standardWidth,
  type FabricFit,
  type FabricWidth,
} from "./fit";
export {
  EDGE_THRESHOLDS,
  checkEdges,
  type EdgeCheckOptions,
  type EdgeCheckResult,
  type EdgePosition,
  type EdgeStatus,
  type SeamId,
  type SeamMismatch,
  type SeamResult,
} from "./edges";
export { analyzeTileFile, type TileFileAnalysis } from "./tile";

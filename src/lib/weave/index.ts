// The Weave Draft Studio engine (docs/BRANCH_AI_PLAN.md §4.3, lines 116-123; docs/SCREENS.md
// §18, lines 253-258; ported from the script in docs/mockups/WeaveStudio.dc.html, lines
// 101-155). Pure TypeScript, no React or DOM, so the studio page, a Web Worker for exports
// and server actions can all use it. Import from "@/lib/weave".
//
// A typical screen: open with `defaultDraft()` or a saved row (`normalizeDraft`), draw the
// grids from the draft and `drawdown(draft)` / `drawdownColors(draft)`, show
// `checkFloats(drawdown(draft))`, edit with the toggles and steppers, export with
// `renderDrawdown` / `renderFullDraft` (PNG) and `writeWif` + `wifFileName` (WIF), import with
// `parseWif`, and check with `draftProblems` before saving to `weave_drafts`.

export * from "./types";
export {
  colorAt,
  compressColors,
  expandRuns,
  isHex,
  normalizeHex,
  normalizeRuns,
  runsLength,
} from "./colors";
export {
  blankDraft,
  draftProblems,
  draftSize,
  isValidDraft,
  loomLabel,
  normalizeDraft,
  pointDraw,
  setDensity,
  setEnds,
  setPicks,
  setShafts,
  setTreadles,
  setWarpColors,
  setWeftColors,
  straightDraw,
  toggleThreading,
  toggleTieup,
  toggleTreadling,
} from "./draft";
export { drawdown, drawdownColors, isLifted, warpColorAt, weftColorAt, type Drawdown } from "./drawdown";
export {
  checkFloats,
  drawdownRepeat,
  floatCells,
  longestFloats,
  type Float,
  type FloatCheck,
  type FloatSide,
  type FloatSystem,
  type FloatWrap,
} from "./floats";
export {
  applyPreset,
  DEFAULT_PRESET_ID,
  defaultDraft,
  fitToRepeat,
  matchPreset,
  MOCKUP_WARP,
  MOCKUP_WEFT,
  PLAIN_WARP,
  presetById,
  presetDraft,
  WEAVE_PRESETS,
  type PresetId,
  type WeavePreset,
} from "./presets";
export {
  DRAFT_COLORS,
  fullDraftLayout,
  largestCellSize,
  MAX_IMAGE_PIXELS,
  MAX_IMAGE_SIDE,
  MOCKUP_CELL_SIZE,
  MOCKUP_GAP_X,
  MOCKUP_GAP_Y,
  renderDrawdown,
  renderFullDraft,
  type DrawdownImageOptions,
  type FullDraftImageOptions,
  type FullDraftLayout,
  type Rect,
  type RgbaImage,
} from "./render";
export { parseWif, WIF_SOURCE_PROGRAM, WIF_SOURCE_VERSION, wifFileName, writeWif, type WifImport } from "./wif";

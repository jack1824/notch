// Colorway Studio's engine (docs/BRANCH_AI_PLAN.md §4.2; docs/SCREENS.md §16; mockup
// docs/mockups/Colorways.dc.html). The UI calls, in order:
// 1. extractColors(print, n) for the color list, backgroundIndex(print, colors) for its ground;
// 2. paletteSources(...) for the "Palette source" select;
// 3. generateColorways(...) for the grid, regenerateUnlocked(...) for "Regenerate unlocked",
//    toggleLock / setAllLocks / pickTarget / manualColor for the side panel's rows, and
//    mappingRows(...) to draw them;
// 4. recolor(print, colors, card.targets) to paint a card or export a file;
// 5. colorwayRecord(card, ids) for "Save to project", and to reopen a saved one
//    variantFromRecord(record, extractColors(print, record.palette.length)).

export * from "./types";
export { ALPHA_THRESHOLD, COLOR_COUNT, assertImageData, backgroundIndex, clampColorCount, extractColors } from "./quantize";
export type { ExtractOptions } from "./quantize";
export { asTarget, leadingColorName, lightnessOf, mapAroundGround, mapToPalette } from "./mapping";
export type { FixedTargets, GroundOptions, MapOptions } from "./mapping";
export { recolor } from "./recolor";
export type { RecolorOptions } from "./recolor";
export {
  BACKGROUND_LABEL,
  COLORWAY_COUNT,
  HEX_HINT,
  ORIGINAL_NAME,
  colorwayRecipes,
  colorwayRecord,
  generateColorways,
  manualColor,
  mappingRows,
  originalVariant,
  paletteSources,
  pickTarget,
  regenerateUnlocked,
  setAllLocks,
  toggleLock,
  variantFromRecord,
} from "./variants";
export type { ColorwayIds, GenerateOptions, MappingRow, PaletteSourceInput, Recipe, RegenerateOptions } from "./variants";

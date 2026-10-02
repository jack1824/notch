// The Sample Log's engine (docs/BRANCH_AI_PLAN.md §4.4; docs/SCREENS.md §17; mockup
// docs/mockups/SampleLog.dc.html). The UI calls techniqueOptions / fibreOptions /
// sampleColorClusters / projectOptions for the filter row, filterSamples and sortSamples (or
// samplesByYear) for the grid, sampleCountLabel for the count, sampleTitle and sampleMeta for
// each card, sampleSpecRows and sampleContext for the detail pane, and newSampleDraft /
// cleanSampleDraft / sampleIssues for the "Log a sample" form.

export * from "./types";
export {
  ALL_TECHNIQUES,
  FIBRE_TERMS,
  META_SEPARATOR,
  NO_FILTER,
  TECHNIQUES,
  fibreOptions,
  fibresOf,
  filterSamples,
  isFiltered,
  isPublicSample,
  projectOptions,
  sampleColorClusters,
  sampleContext,
  sampleCountLabel,
  sampleMeta,
  sampleSpecRows,
  sampleTitle,
  samplesByYear,
  sortSamples,
  techniqueLabel,
  techniqueOptions,
} from "./library";
export type { Option, SampleFilter, SampleYear, SpecRow } from "./library";
export { RECIPE_UNITS, fabricWeightG, formatAmount, formatBath, formatMinutes, formatNumber, formatRecipeRow, wofGrams } from "./recipe";
export {
  GSM_RANGE,
  MAX_MINUTES,
  TEMP_RANGE,
  cleanSampleDraft,
  cleanTags,
  newRecipeRow,
  newSampleDraft,
  sampleFromWeave,
  sampleIssues,
} from "./draft";
export type { SampleIssue, WeaveSampleSource } from "./draft";

// Print Studio (docs/BRANCH_AI_PLAN.md §6.2 and §6.3, docs/SCREENS.md §26, milestone N6):
// export presets with their size math, and the print partner handoff. The print check itself
// is src/lib/preflight; the repeat's real-size math is src/lib/repeat/size.ts.
//
//   EXPORT_PRESETS, presetById, checkSetFor, presetExportSize   the seven presets (presets.ts)
//   pageSize, matchPaperSize, mmToPx, effectiveDpiMm            paper sizes and DPI (sizes.ts)
//   prepareHandoff, buildHandoffMessage, findPlaceholders        the prefilled message (handoff.ts)
//   partnersFor, PLACEHOLDER_PARTNERS                            the partner picker (partners.ts)

export * from "./types";
export * from "./sizes";
export * from "./presets";
export * from "./partners";
export * from "./handoff";

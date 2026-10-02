// The Fit Log's engine (docs/BRANCH_AI_PLAN.md §5.6; docs/SCREENS.md §25;
// docs/mockups/FitLog.dc.html). Pure functions over the fittings record: the log per look and
// the checks before a fitting is saved (log.ts), and the comparison of two fittings against
// the look's tech pack (compare.ts). No React, no store.

export * from "./types";
export * from "./log";
export * from "./compare";

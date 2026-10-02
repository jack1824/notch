// The Fabric and Trims Tracker's engine (docs/BRANCH_AI_PLAN.md §5.5; docs/SCREENS.md §24).
// Pure functions over the materials record: the sums per row, per look and for the
// collection, the bill of materials for a look's tech pack (totals.ts), and the checks before
// a row is saved (validate.ts). No React, no store.

export * from "./types";
export * from "./totals";
export * from "./validate";

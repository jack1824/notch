// The Range Planner's engine (docs/BRANCH_AI_PLAN.md §5.3; docs/SCREENS.md §23;
// docs/mockups/RangePlanner.dc.html). Pure functions over the range_plans record: the model
// and its edits (looks.ts), the summary strip's counts (summary.ts), the rule-based checks
// (checks.ts) and the Range Critic's input and output shapes (critic.ts). No React, no store.

export * from "./types";
export * from "./format";
export * from "./looks";
export * from "./summary";
export * from "./checks";
export * from "./critic";
export { sampleRangeLooks } from "./sample";

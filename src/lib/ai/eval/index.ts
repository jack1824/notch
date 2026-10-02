// The golden set and the offline scorer for the provider spike (docs/BRANCH_AI_PLAN.md §7.2).
// Nothing here calls a provider. The spike:
// 1. runs spikeCases() on each provider:model it compares, through runCapability (run.ts)
//    with each fixture's input and context, and records the raw text of the first try and of
//    the repair (if any), the usage and the latency as RecordedRun;
// 2. scores each run with scoreRun (schema validity, check(), the case's expectations, the
//    principle checks, canaries from injected instructions);
// 3. adds blind rubric scores (1 to 5) and the day's prices, and calls summarizeRoutes and
//    chooseRoute: the cheapest route within 0.3 rubric points of the best, with at least 95%
//    first-try schema validity and no principle failures. The result goes in §7.2.
// Fixtures are synthetic (the seed personas), so the NVIDIA trial may be in the comparison.

export * from "./cases";
export * from "./fixtures";
export * from "./golden";
export * from "./principle-checks";
export * from "./score";

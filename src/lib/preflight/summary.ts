import type { CheckStatus, PreflightCheck } from "./types";

// The summary beside "Print check" (RepeatMaker.dc.html:96 and 152-153, PrintStudio.dc.html:69
// and 109-113): "Ready to print" or a count of things to fix, in the color of the worst level.
// docs/DESIGN_SYSTEM.md ("Status colors") asks for the levels in words too: "2 things to fix:
// 1 error, 1 warning". Notes (info) never count as things to fix, so the RepeatMaker mockup's
// gray color mode note still reads "Ready to print". Errors block the export (SCREENS.md §26).

export interface PreflightSummary {
  errors: number;
  warnings: number;
  notes: number;
  passed: number;
  /** errors + warnings */
  toFix: number;
  /** The worst level present, for the summary color: notes and passes read as success. */
  tone: "success" | "warning" | "error";
  /** "Ready to print", "1 thing to fix", "2 things to fix" (the mockups' line). */
  short: string;
  /** The short line with the levels in words when there is something to fix: "2 things to fix: 1 error, 1 warning". */
  label: string;
  /** True when an error blocks the export. */
  blocksExport: boolean;
}

export function summarizeChecks(checks: readonly PreflightCheck[]): PreflightSummary {
  const count = (status: CheckStatus) => checks.filter((check) => check.status === status).length;
  const errors = count("error");
  const warnings = count("warning");
  const toFix = errors + warnings;
  const short = toFix === 0 ? "Ready to print" : `${toFix} ${toFix === 1 ? "thing" : "things"} to fix`;
  const levels = [
    errors > 0 ? `${errors} ${errors === 1 ? "error" : "errors"}` : null,
    warnings > 0 ? `${warnings} ${warnings === 1 ? "warning" : "warnings"}` : null,
  ].filter((level): level is string => level !== null);
  return {
    errors,
    warnings,
    notes: count("info"),
    passed: count("pass"),
    toFix,
    tone: errors > 0 ? "error" : warnings > 0 ? "warning" : "success",
    short,
    label: toFix === 0 ? short : `${short}: ${levels.join(", ")}`,
    blocksExport: errors > 0,
  };
}

/** Checks ordered for display: errors first, then warnings, notes and passes, keeping the plan's order within a level. */
export function sortByStatus(checks: readonly PreflightCheck[]): PreflightCheck[] {
  const rank: Record<CheckStatus, number> = { error: 0, warning: 1, info: 2, pass: 3 };
  return checks
    .map((check, index) => ({ check, index }))
    .sort((a, b) => rank[a.check.status] - rank[b.check.status] || a.index - b.index)
    .map(({ check }) => check);
}

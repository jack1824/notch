import type { PresetId } from "../print/presets";
import { checkSetFor } from "../print/presets";
import { fabricPreflight, type FabricPreflightInput } from "./fabric";
import { paperPreflight, type PaperPreflightInput } from "./paper";
import type { PreflightCheck } from "./types";

// The print check (docs/BRANCH_AI_PLAN.md §6.1, docs/SCREENS.md §26, milestones N2 for fabric
// and N6 for paper). Each rule is a pure function of plain data returning a PreflightCheck;
// runPreflight picks the check set for a preset, as the mockup's script does
// (PrintStudio.dc.html:96-108): the fabric checks for the fabric sample, the paper checks for
// every other preset, the colorway sheet included (the plan's rule; the mockup runs fabric
// checks for it). The pixel measurements behind the fabric checks come from src/lib/repeat
// (checkEdges, analyzeTileFile) and countPrintColors here.
//
//   runPreflight     the check set for a preset
//   fabricPreflight  the seven fabric checks (fabric.ts)
//   paperPreflight   the four paper checks (paper.ts)
//   summarizeChecks  "Ready to print" or "2 things to fix: 1 error, 1 warning" (summary.ts)
//   countPrintColors the inks in a print, for screen printing (colors.ts)

export * from "./types";
export * from "./fabric";
export * from "./paper";
export * from "./summary";
export * from "./colors";

export type PreflightRequest =
  | ({ medium: "fabric" } & FabricPreflightInput)
  | ({ medium: "paper" } & PaperPreflightInput);

/**
 * Runs the check set for a preset. Throws when the request's medium is not the preset's
 * (a fabric request for the A3 jury board): the UI builds the request from the preset, so a
 * mismatch is a bug, not a student mistake.
 */
export function runPreflight(preset: PresetId, request: PreflightRequest): PreflightCheck[] {
  const medium = checkSetFor(preset);
  if (request.medium !== medium) {
    throw new Error(`The ${preset} preset runs the ${medium} checks, but got a ${request.medium} request.`);
  }
  return request.medium === "fabric" ? fabricPreflight(request) : paperPreflight({ ...request, preset });
}

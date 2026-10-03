import { checkFit } from "../fit/compare";
import type { Fitting } from "../fit/types";
import type { TechPack } from "../types";

// The tech pack's deterministic checks (docs/BRANCH_AI_PLAN.md §7.2, technical_checker: "Runs
// deterministic checks first (preflight, missing fields, grading consistency); AI explains and
// catches what rules miss"). Pure, like src/lib/preflight: each result is the shape the
// capability's input takes (id, status, title, message, location), worked out by code, so
// the Assistant can explain a result but never change it. A look's fittings are checked too:
// each point measured on the toile against the pack's sample size, within its tolerance
// (src/lib/fit/compare.ts).

export type RuleStatus = "pass" | "info" | "warning" | "error";

export interface RuleResult {
  id: string;
  status: RuleStatus;
  title: string;
  message: string;
  location: string | null;
}

/** The most rule results sent (the capability takes 40). */
export const MAX_RULES = 40;

const cm = (value: number) => `${Math.round(value * 100) / 100} cm`;

/** A point's name as a location: "A, bust" (lowercased after the code, cut short; "CB length" keeps its capitals). */
function pointLabel(code: string, name: string): string {
  const short = name.split(",")[0].trim();
  const acronym = /^[A-Z]{2}/.test(short);
  return `${code}${short ? `, ${acronym ? short : `${short.charAt(0).toLowerCase()}${short.slice(1)}`}` : ""}`.slice(0, 60);
}

/** "2.8 m", "12 pcs": a number with a unit; "2.8" alone has none. */
const HAS_UNIT = /\d\s*[a-z"']/i;
const HAS_NUMBER = /\d/;

/** The fittings to check: the newest one with something measured, per look, newest look first. */
function newestMeasured(fittings: readonly Fitting[]): Fitting[] {
  const byLook = new Map<number, Fitting>();
  for (const fitting of fittings) {
    if (Object.keys(fitting.measured ?? {}).length === 0) continue;
    const kept = byLook.get(fitting.look_no);
    if (!kept || fitting.fit_no > kept.fit_no) byLook.set(fitting.look_no, fitting);
  }
  return [...byLook.values()].sort((a, b) => a.look_no - b.look_no);
}

/**
 * Every check of the pack, problems first in the order found, then one "pass" line per
 * area that had none. `fittings` are the fittings of the look this pack is for.
 */
export function techPackRules(pack: TechPack, fittings: readonly Fitting[] = []): RuleResult[] {
  const found: RuleResult[] = [];
  const add = (result: RuleResult) => found.push(result);

  // The look and its sizes.
  if (!pack.look_name.trim()) {
    add({ id: "look_name", status: "warning", title: "Look name", message: "The tech pack has no look name, so the factory cannot tell which look it is for.", location: "Header" });
  }
  const sizes = pack.sizes.map((size) => size.trim()).filter(Boolean);
  if (sizes.length === 0) {
    add({ id: "sizes", status: "error", title: "Sizes", message: "No sizes are listed. Add the size range the look is made in.", location: "Size columns" });
  } else if (!sizes.includes(pack.sample_size)) {
    add({ id: "sample_size", status: "error", title: "Sample size", message: `The sample size ${pack.sample_size || "(none)"} is not one of the sizes (${sizes.join(", ")}).`, location: "Size columns" });
  }

  // Points of measure.
  if (pack.measurements.length === 0) {
    add({ id: "measurements", status: "error", title: "Points of measure", message: "There are no points of measure. Add at least bust, waist, hip and length for the sample size.", location: "Measurements" });
  }
  const codes = new Map<string, number>();
  for (const point of pack.measurements) codes.set(point.code.trim().toUpperCase(), (codes.get(point.code.trim().toUpperCase()) ?? 0) + 1);
  for (const [code, count] of codes) {
    if (code && count > 1) add({ id: `duplicate_${code}`, status: "error", title: "Point codes", message: `${count} points share the code ${code}, so a callout on the flat cannot say which one it means.`, location: code });
  }
  for (const point of pack.measurements) {
    const label = pointLabel(point.code, point.name);
    const id = point.code.trim().toUpperCase() || "point";
    if (!point.name.trim()) add({ id: `name_${id}`, status: "warning", title: "Point name", message: `Point ${point.code} has no name, so where to measure it is unclear.`, location: point.code });
    const sample = point.values[pack.sample_size];
    if (sizes.includes(pack.sample_size) && (typeof sample !== "number" || !Number.isFinite(sample))) {
      add({ id: `sample_${id}`, status: "error", title: "Sample size value", message: `${label} has no value at the sample size ${pack.sample_size}.`, location: `${label}, size ${pack.sample_size}` });
    }
    const missing = sizes.filter((size) => size !== pack.sample_size && typeof point.values[size] !== "number");
    if (missing.length > 0) {
      add({ id: `graded_${id}`, status: "warning", title: "Graded values", message: `${label} is not graded for ${missing.join(", ")}.`, location: label });
    }
    if (!(point.tolerance > 0)) {
      add({ id: `tolerance_${id}`, status: "warning", title: "Tolerance", message: `${label} has no tolerance, so every fitting will read as off.`, location: label });
    }
    // Grading: in size order the values should all rise (or all fall), in steps that do not jump.
    const graded = sizes.map((size) => point.values[size]).filter((value): value is number => typeof value === "number" && Number.isFinite(value));
    if (graded.length >= 3 || (graded.length === 2 && graded[0] === graded[1])) {
      const steps = graded.slice(1).map((value, i) => value - graded[i]);
      const rising = steps.every((step) => step > 0);
      const falling = steps.every((step) => step < 0);
      if (!rising && !falling) {
        add({ id: `grading_${id}`, status: "warning", title: "Grading order", message: `${label} does not go steadily up or down across the sizes (${graded.map(cm).join(", ")}).`, location: label });
      } else if (steps.length >= 2) {
        const sizesOfSteps = steps.map(Math.abs);
        const spread = Math.max(...sizesOfSteps) - Math.min(...sizesOfSteps);
        if (spread > 1.5) {
          add({ id: `grade_steps_${id}`, status: "info", title: "Grade steps", message: `${label} grades in uneven steps (${sizesOfSteps.map(cm).join(", ")}). Check that is intended.`, location: label });
        }
      }
    }
  }

  // Bill of materials.
  const lines = pack.bom.filter((line) => line.item.trim() || line.details.trim() || line.qty.trim());
  if (lines.length === 0) {
    add({ id: "bom", status: "warning", title: "Bill of materials", message: "The bill of materials is empty. List the shell fabric, lining, thread and trims with quantities.", location: "Bill of materials" });
  }
  lines.forEach((line, index) => {
    const where = line.item.trim() || `Line ${index + 1}`;
    if (!line.item.trim()) add({ id: `bom_item_${index + 1}`, status: "warning", title: "Bill of materials", message: `Line ${index + 1} has no item name.`, location: `Bill of materials, line ${index + 1}` });
    if (!line.qty.trim()) add({ id: `bom_qty_${index + 1}`, status: "warning", title: "Quantity", message: `${where} has no quantity.`, location: `Bill of materials, ${where}`.slice(0, 80) });
    else if (HAS_NUMBER.test(line.qty) && !HAS_UNIT.test(line.qty)) {
      add({ id: `bom_unit_${index + 1}`, status: "info", title: "Quantity unit", message: `${where}'s quantity "${line.qty.trim()}" has no unit (m, cm, pcs).`, location: `Bill of materials, ${where}`.slice(0, 80) });
    }
  });

  // Flats and callouts.
  const missingFlats = (["front", "back"] as const).filter((side) => !pack.flats[side]);
  if (missingFlats.length > 0) {
    add({ id: "flats", status: "info", title: "Flats", message: `The ${missingFlats.join(" and ")} flat ${missingFlats.length === 1 ? "is" : "are"} the outline Notch draws, not your own drawing.`, location: "Flats" });
  }
  const pointCodes = new Set(pack.measurements.map((point) => point.code.trim().toUpperCase()));
  const calledOut = new Set<string>();
  for (const callout of pack.flats.callouts) {
    const label = callout.label.trim().toUpperCase();
    if (/^[A-Z]{1,2}$/.test(label)) {
      calledOut.add(label);
      if (!pointCodes.has(label)) add({ id: `callout_${label}`, status: "warning", title: "Callouts", message: `The ${callout.flat} flat has a callout ${label}, but no point of measure has that code.`, location: `${callout.flat} flat` });
    }
  }
  const notShown = pack.measurements.filter((point) => point.code.trim() && !calledOut.has(point.code.trim().toUpperCase()));
  if (pack.measurements.length > 0 && notShown.length > 0) {
    add({ id: "callouts_missing", status: "info", title: "Callouts", message: `${notShown.map((point) => point.code).join(", ")} ${notShown.length === 1 ? "is" : "are"} not marked on a flat.`, location: "Flats" });
  }

  // Fittings measured against the pack.
  for (const fitting of newestMeasured(fittings)) {
    const off = checkFit(pack, fitting.measured).filter((check) => check.status === "over" || check.status === "under");
    for (const check of off) {
      const where = `Look ${fitting.look_no}, fit ${fitting.fit_no}, ${pointLabel(check.code, check.name)}`.slice(0, 80);
      add({
        id: `fit_${fitting.look_no}_${fitting.fit_no}_${check.code}`.slice(0, 60),
        status: "warning",
        title: "Fit against spec",
        message: `Measured ${cm(check.measured ?? 0)} against ${cm(check.spec ?? 0)} at size ${pack.sample_size}: ${check.delta! > 0 ? "+" : ""}${cm(check.delta ?? 0)}, outside ±${cm(check.tolerance)}.`,
        location: where,
      });
    }
  }

  const problems = found.slice(0, MAX_RULES);
  const areas: [string, string, (result: RuleResult) => boolean][] = [
    ["measurements_ok", "Points of measure", (result) => /^(measurements|duplicate_|name_|sample_|graded_|tolerance_|grading_|grade_steps_)/.test(result.id)],
    ["bom_ok", "Bill of materials", (result) => result.id.startsWith("bom")],
  ];
  for (const [id, title, inArea] of areas) {
    if (problems.length < MAX_RULES && !found.some(inArea)) problems.push({ id, status: "pass", title, message: `${title}: nothing missing.`, location: null });
  }
  return problems.map((result) => ({ ...result, message: result.message.slice(0, 400), location: result.location?.slice(0, 80) ?? null }));
}

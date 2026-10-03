import { counted } from "../range/format";
import { MAX_FIT_CM } from "./log";
import type { Measurement, TechPack } from "../types";
import type {
  FitCheckSummary,
  FitComparison,
  FitMeasured,
  FitSpec,
  MeasuredFit,
  PointCheck,
  PointComparison,
  PointMovement,
  PointStatus,
  PointTrend,
} from "./types";

// The fitting comparison (docs/BRANCH_AI_PLAN.md:169, "Side-by-side compare of two fittings";
// FitLog.dc.html:43-70). The mockup compares two fittings by photo, issues and changes; this
// adds the measurements: each point of measure taken on the toile is checked against the look's
// tech pack at its sample size, within the point's tolerance (TechPack.measurements, the
// Measurement shape in src/lib/types.ts), and two fittings are compared point by point to show
// which moved into tolerance, which moved out, and which got closer. What was measured comes
// in as FitMeasured (a fitting's `measured`, types.ts).
//
// A point is in tolerance when |measured − spec| ≤ tolerance, both to a hundredth of a cm. A
// negative or missing tolerance counts as 0. Measured codes that are not in the tech pack are
// ignored; the tech pack decides the points and their order.

/** Hundredths of a cm, dropping float noise. */
function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** The tolerance to check against: the point's, or 0 when it is negative or not a number. */
export function toleranceOf(measurement: Pick<Measurement, "tolerance">): number {
  const tolerance = finite(measurement.tolerance);
  return tolerance !== null && tolerance > 0 ? tolerance : 0;
}

/** One point of measure at one fitting. */
export function checkPoint(measurement: Measurement, sampleSize: string, measured: number | null | undefined): PointCheck {
  const spec = finite(measurement.values[sampleSize]);
  const value = finite(measured);
  const tolerance = toleranceOf(measurement);
  const base = { code: measurement.code, name: measurement.name, spec, tolerance, measured: value };
  if (spec === null) return { ...base, delta: null, status: "no_spec" };
  if (value === null) return { ...base, delta: null, status: "not_measured" };
  const delta = round2(value - spec);
  const status: PointStatus = Math.abs(delta) <= round2(tolerance) ? "in" : delta > 0 ? "over" : "under";
  return { ...base, delta, status };
}

/** Every point of the tech pack at one fitting, in the tech pack's order. */
export function checkFit(spec: FitSpec, measured: FitMeasured): PointCheck[] {
  return spec.measurements.map((measurement) => checkPoint(measurement, spec.sample_size, measured[measurement.code]));
}

export function summarizeChecks(checks: readonly PointCheck[]): FitCheckSummary {
  const count = (statuses: PointStatus[]) => checks.filter((check) => statuses.includes(check.status)).length;
  return {
    points: checks.length,
    measured: count(["in", "over", "under"]),
    inTolerance: count(["in"]),
    outOfTolerance: count(["over", "under"]),
    notMeasured: count(["not_measured"]),
    noSpec: count(["no_spec"]),
  };
}

function isChecked(check: PointCheck): boolean {
  return check.status === "in" || check.status === "over" || check.status === "under";
}

function movementOf(before: PointCheck, after: PointCheck): PointMovement {
  // The spec is the tech pack's, shared by both fittings.
  if (before.status === "no_spec" || after.status === "no_spec") return "no_spec";
  if (!isChecked(before) || !isChecked(after)) return "not_measured";
  const wasIn = before.status === "in";
  const isIn = after.status === "in";
  if (wasIn && isIn) return "stayed_in";
  if (isIn) return "moved_in";
  if (wasIn) return "moved_out";
  return "stayed_out";
}

function trendOf(before: PointCheck, after: PointCheck): PointTrend | null {
  if (before.delta === null || after.delta === null) return null;
  const was = Math.abs(before.delta);
  const now = Math.abs(after.delta);
  return now < was ? "closer" : now > was ? "further" : "same";
}

/**
 * Two fittings point by point against the tech pack. The earlier fit (lower fit_no) is
 * "before" whichever order they come in, so the comparison always reads forward in time.
 */
export function compareFittings(spec: FitSpec, a: MeasuredFit, b: MeasuredFit): FitComparison {
  const [first, second] = a.fit_no <= b.fit_no ? [a, b] : [b, a];
  const beforeChecks = checkFit(spec, first.measured);
  const afterChecks = checkFit(spec, second.measured);

  const points: PointComparison[] = beforeChecks.map((before, index) => {
    const after = afterChecks[index];
    return {
      code: before.code,
      name: before.name,
      spec: before.spec,
      tolerance: before.tolerance,
      before,
      after,
      change: before.measured !== null && after.measured !== null ? round2(after.measured - before.measured) : null,
      movement: movementOf(before, after),
      trend: trendOf(before, after),
    };
  });

  const count = (movement: PointMovement) => points.filter((point) => point.movement === movement).length;
  return {
    before_fit_no: first.fit_no,
    after_fit_no: second.fit_no,
    sample_size: spec.sample_size,
    points,
    summary: {
      movedIn: count("moved_in"),
      movedOut: count("moved_out"),
      stayedIn: count("stayed_in"),
      stayedOut: count("stayed_out"),
      notMeasured: count("not_measured"),
      noSpec: count("no_spec"),
      before: summarizeChecks(beforeChecks),
      after: summarizeChecks(afterChecks),
    },
  };
}

// ---------------------------------------------------------------------------------------
// What the screen prints
// ---------------------------------------------------------------------------------------

/**
 * A measurement as typed on the Fit Log, in cm: a number from 0 to MAX_FIT_CM ("93,5" reads
 * as 93.5), undefined for an empty field (not measured), or null for text that is not a
 * measurement ("abc", "-3", "1200").
 */
export function typedCm(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return undefined;
  const value = Number(trimmed.replace(",", "."));
  return Number.isFinite(value) && value >= 0 && value <= MAX_FIT_CM ? value : null;
}

/** cm as data: 1.5 → "1.5", 2 → "2". */
export function formatCm(value: number): string {
  return String(round2(value));
}

/** A signed difference: 1.5 → "+1.5", -2 → "−2" (a minus sign), 0 → "0". */
export function formatDelta(value: number): string {
  const rounded = round2(value);
  if (rounded === 0) return "0";
  return rounded > 0 ? `+${rounded}` : `−${Math.abs(rounded)}`;
}

/**
 * What a point needs, in plain words. Over or under says by how much against the spec and
 * what to do: "2 cm over the spec (±1). Reduce it by 2 cm."
 */
export function pointAdvice(check: PointCheck): string {
  const tolerance = `(±${formatCm(check.tolerance)})`;
  switch (check.status) {
    case "in":
      return check.delta === 0 ? "On the spec." : `Within tolerance ${tolerance}.`;
    case "over":
      return `${formatCm(check.delta ?? 0)} cm over the spec ${tolerance}. Reduce it by ${formatCm(check.delta ?? 0)} cm.`;
    case "under":
      return `${formatCm(Math.abs(check.delta ?? 0))} cm under the spec ${tolerance}. Add ${formatCm(Math.abs(check.delta ?? 0))} cm.`;
    case "not_measured":
      return "Not measured at this fitting.";
    case "no_spec":
      return "No spec for the sample size. Add it in the tech pack.";
  }
}

export const MOVEMENT_LABELS: Record<PointMovement, string> = {
  moved_in: "Now in tolerance",
  moved_out: "Now out of tolerance",
  stayed_in: "Still in tolerance",
  stayed_out: "Still out of tolerance",
  not_measured: "Not measured at both fittings",
  no_spec: "No spec for the sample size",
};

/**
 * One fitting in one line: "3 of 5 points in tolerance", with what could not be checked after
 * it ("1 of 5 points in tolerance, 1 not measured, 1 with no spec").
 */
export function fitSummaryLine(summary: FitCheckSummary): string {
  if (summary.points === 0) return "No points of measure in the tech pack yet";
  const parts = [`${summary.inTolerance} of ${counted(summary.points, "point", "points")} in tolerance`];
  if (summary.notMeasured > 0) parts.push(`${summary.notMeasured} not measured`);
  if (summary.noSpec > 0) parts.push(`${summary.noSpec} with no spec`);
  return parts.join(", ");
}

/**
 * The comparison in one line: "2 points moved into tolerance, 1 moved out". Without
 * movement: "No point moved in or out of tolerance".
 */
export function comparisonLine(comparison: FitComparison): string {
  const { movedIn, movedOut } = comparison.summary;
  if (movedIn === 0 && movedOut === 0) return "No point moved in or out of tolerance";
  const parts: string[] = [];
  if (movedIn > 0) parts.push(`${counted(movedIn, "point", "points")} moved into tolerance`);
  if (movedOut > 0) parts.push(movedIn > 0 ? `${movedOut} moved out` : `${counted(movedOut, "point", "points")} moved out of tolerance`);
  return parts.join(", ");
}

/**
 * The tech pack whose spec a look's fittings are checked against. tech_packs has no look
 * number column, so the look is read from the start of its name, "Look 3, the rain dress"
 * (src/lib/mock/tech-pack.ts). null when no pack names the look.
 */
export function techPackForLook<T extends Pick<TechPack, "look_name">>(techPacks: readonly T[], lookNo: number): T | null {
  return techPacks.find((pack) => Number(/^\s*look\s+(\d+)\b/i.exec(pack.look_name)?.[1]) === lookNo) ?? null;
}

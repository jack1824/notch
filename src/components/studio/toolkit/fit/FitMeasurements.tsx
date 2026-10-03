"use client";

import Link from "next/link";
import { CircleAlert, CircleCheck, CircleX, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import { useId } from "react";
import type { SaveState } from "@/components/studio/tech-pack/autosave";
import { cx } from "@/lib/cx";
import type { FitSpecView, FittingView } from "@/lib/data/fit";
import {
  checkFit,
  compareFittings,
  comparisonLine,
  fitSummaryLine,
  formatCm,
  formatDelta,
  MOVEMENT_LABELS,
  pointAdvice,
  summarizeChecks,
  typedCm,
} from "@/lib/fit/compare";
import type { FitMeasured, PointCheck, PointComparison } from "@/lib/fit/types";
import { SaveStatus } from "../range/SaveStatus";

// The fittings against the look's tech pack (docs/BRANCH_AI_PLAN.md §5.6, "Side-by-side compare
// of two fittings"; the engine's compareFittings in src/lib/fit/compare.ts): each point of
// measure with its spec at the sample size and its tolerance, what was measured on the toile
// at each fitting, whether that is in tolerance, and how the point moved between the two.
// Results are check results, so they take the status colors, always with an icon and words.
//
// What is typed is checked at once and saved with the fitting (its `measured`; FitLog saves it
// once typing pauses). A point with no spec at the sample size can still be measured: it is
// saved, and checked once the tech pack has the spec.

export interface FitMeasurementsProps {
  lookNo: number;
  spec: FitSpecView | null;
  /** The project's tech pack, whichever look it names. */
  techPack: { lookName: string; lookNo: number | null } | null;
  techPackHref: string;
  /** The fittings shown, the earlier first; one when the look has one. */
  fittings: FittingView[];
  /** What was typed per fitting and point code, over the saved measurements. */
  drafts: Record<string, Record<string, string>>;
  onMeasure: (fitting: FittingView, code: string, value: string) => void;
  /** Whether the measurements typed here are saved yet. */
  saveState: SaveState;
  className?: string;
}

/** Typed text that is not a measurement in cm ("abc", "-3"); empty text is just not measured yet. */
function unreadable(text: string | undefined): boolean {
  return text !== undefined && typedCm(text) === null;
}

/**
 * What a fitting measured: the saved points with what was typed here over them. A cleared
 * field is not measured; text that is not a measurement yet keeps the saved value, as the
 * save does.
 */
function measuredOf(fitting: FittingView, drafts: Record<string, string> | undefined): FitMeasured {
  const measured: FitMeasured = { ...fitting.measured };
  for (const [code, text] of Object.entries(drafts ?? {})) {
    const value = typedCm(text);
    if (value === undefined) delete measured[code];
    else if (value !== null) measured[code] = value;
  }
  return measured;
}

/** A field's text: what was typed here, else the saved measurement. */
function textOf(fitting: FittingView, drafts: Record<string, string> | undefined, code: string): string {
  const typed = drafts?.[code];
  if (typed !== undefined) return typed;
  const saved = fitting.measured[code];
  return saved === undefined ? "" : formatCm(saved);
}

type Level = "ok" | "warning" | "error" | "info";

const LEVEL: Record<Level, { icon: LucideIcon; text: string; icon_: string }> = {
  ok: { icon: CircleCheck, text: "text-success", icon_: "text-success" },
  warning: { icon: TriangleAlert, text: "text-warning-ink", icon_: "text-warning" },
  error: { icon: CircleX, text: "text-error", icon_: "text-error" },
  info: { icon: Info, text: "text-ink-2", icon_: "text-info" },
};

function Status({ level, children, className }: { level: Level; children: string; className?: string }) {
  const { icon: Icon, text, icon_ } = LEVEL[level];
  return (
    <span className={cx("flex items-start gap-1.5 text-12 leading-[1.35] font-semibold", text, className)}>
      <Icon size={14} strokeWidth={1.75} aria-hidden className={cx("mt-px shrink-0", icon_)} />
      <span>{children}</span>
    </span>
  );
}

/**
 * One fitting's result for a point, short on screen ("+0.5, in", "+3, over") and in full for
 * screen readers (pointAdvice: "3 cm over the spec (±1). Reduce it by 3 cm.").
 */
function PointResult({ check }: { check: PointCheck }) {
  if (check.status === "not_measured" || check.status === "no_spec" || check.delta === null) return null;
  const short =
    check.status === "in"
      ? check.delta === 0
        ? "On the spec"
        : `${formatDelta(check.delta)}, in`
      : `${formatDelta(check.delta)}, ${check.status === "over" ? "over" : "under"}`;
  return (
    <span>
      <span aria-hidden="true">
        <Status level={check.status === "in" ? "ok" : "error"}>{short}</Status>
      </span>
      <span className="sr-only">{pointAdvice(check)}</span>
    </span>
  );
}

function Movement({ point }: { point: PointComparison }) {
  const level: Level =
    point.movement === "moved_in" || point.movement === "stayed_in"
      ? "ok"
      : point.movement === "moved_out"
        ? "error"
        : point.movement === "stayed_out"
          ? "warning"
          : "info";
  const trend = point.movement === "stayed_out" && point.trend && point.trend !== "same" ? (point.trend === "closer" ? "closer to the spec" : "further from the spec") : null;
  // With no spec to check against, how much the point changed between the fittings still shows.
  const change = point.movement === "no_spec" && point.change !== null ? `Changed ${formatDelta(point.change)} cm` : null;
  return (
    <div className="flex flex-col gap-0.5">
      {level === "info" ? (
        <span className="text-12 text-ink-2">{MOVEMENT_LABELS[point.movement]}</span>
      ) : (
        <Status level={level}>{MOVEMENT_LABELS[point.movement]}</Status>
      )}
      {trend ? <span className="pl-5 text-12 text-ink-2">{`Now ${trend}`}</span> : null}
      {change ? <span className="font-mono text-12 text-ink-2">{change}</span> : null}
    </div>
  );
}

const HEAD = "border-b border-ink px-2.5 py-2 text-left text-13 font-semibold whitespace-nowrap";
const CELL = "px-2.5 py-2 align-top";

export function FitMeasurements({
  lookNo,
  spec,
  techPack,
  techPackHref,
  fittings,
  drafts,
  onMeasure,
  saveState,
  className,
}: FitMeasurementsProps) {
  const headingId = useId();
  const noteId = useId();
  const heading = (
    <h2 id={headingId} className="text-17 font-semibold">
      Against the tech pack
    </h2>
  );

  if (!spec || spec.measurements.length === 0) {
    const reason = !techPack
      ? "This project has no tech pack yet. Start one to check each fitting against its measurements and tolerances."
      : !spec
        ? `The tech pack is for ${techPack.lookName.trim() || "another look"}, so look ${lookNo} has no spec to check against. A fitting is checked against the tech pack that names its look.`
        : "The tech pack has no points of measure yet. Add them to check each fitting against the spec.";
    return (
      <section aria-labelledby={headingId} className={cx("flex flex-col gap-2", className)}>
        {heading}
        <p className="max-w-[62ch] text-14 leading-normal text-ink-2">
          {reason}{" "}
          <Link href={techPackHref} className="touch-target font-semibold whitespace-nowrap text-indigo hover:underline">
            {techPack ? "Open the tech pack" : "Start the tech pack"}
          </Link>
        </p>
      </section>
    );
  }

  const [first, second] = fittings;
  const measuredFirst = measuredOf(first, drafts[first.id]);
  const comparison = second
    ? compareFittings(
        spec,
        { fit_no: first.fitNo, measured: measuredFirst },
        { fit_no: second.fitNo, measured: measuredOf(second, drafts[second.id]) },
      )
    : null;
  const single = second ? null : checkFit(spec, measuredFirst);
  const columns = second ? [first, second] : [first];
  const checksFor = (index: number, row: number): PointCheck =>
    comparison ? (index === 0 ? comparison.points[row].before : comparison.points[row].after) : (single as PointCheck[])[row];

  const summaries = comparison ? [comparison.summary.before, comparison.summary.after] : [summarizeChecks(single as PointCheck[])];
  const anyMeasured = summaries.some((summary) => summary.measured > 0);
  // The spec is the tech pack's, the same for both fittings: none at the sample size means
  // nothing can be checked yet, though every point can be measured and saved.
  const noSpecYet = summaries[0].noSpec === summaries[0].points;
  const headline: { level: Level; text: string } = noSpecYet
    ? {
        level: "info",
        text: `The tech pack has no spec at size ${spec.sample_size} yet. What you measure is saved, and checked once the spec is in.`,
      }
    : !anyMeasured
    ? { level: "info", text: "Type what you measured on the toile to check it against the spec." }
    : comparison
      ? {
          level: comparison.summary.movedOut > 0 ? "error" : comparison.summary.stayedOut > 0 ? "warning" : "ok",
          text: comparisonLine(comparison),
        }
      : {
          level: summaries[0].outOfTolerance > 0 ? "error" : "ok",
          text: fitSummaryLine(summaries[0]),
        };

  return (
    <section aria-labelledby={headingId} className={cx("flex flex-col gap-3", className)}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {heading}
        <span className="text-13 text-ink-2">
          {`${spec.lookName}, sample size `}
          <span className="font-mono">{spec.sample_size}</span>
        </span>
      </div>
      <div role="status" className="flex flex-col gap-1">
        <Status level={headline.level} className="text-14">
          {headline.text}
        </Status>
        {noSpecYet ? (
          <Link href={techPackHref} className="self-start pl-5 text-14 font-semibold text-indigo hover:underline touch-target">
            Add the spec in the tech pack
          </Link>
        ) : null}
        {anyMeasured
          ? columns.map((fitting, index) => (
              <p key={fitting.id} className="pl-5 text-13 text-ink-2">{`${fitting.name}: ${fitSummaryLine(summaries[index])}`}</p>
            ))
          : null}
      </div>

      <div className="overflow-x-auto">
        <table aria-describedby={noteId} className="w-full min-w-[600px] border-collapse border border-line bg-card text-14 leading-[1.3]">
          <caption className="sr-only">
            {`Points of measure for look ${lookNo}: the spec at size ${spec.sample_size}, its tolerance, and what each fitting measured.`}
          </caption>
          <thead>
            <tr>
              <th scope="col" className={cx(HEAD, "sticky left-0 z-10 bg-card")}>
                Point of measure
              </th>
              <th scope="col" className={cx(HEAD, "text-right")}>
                {`Spec ${spec.sample_size}`}
              </th>
              <th scope="col" className={cx(HEAD, "text-right")}>
                Tol. +/-
              </th>
              {columns.map((fitting) => (
                <th key={fitting.id} scope="col" className={HEAD}>
                  {`${fitting.name}, cm`}
                </th>
              ))}
              {comparison ? (
                <th scope="col" className={HEAD}>
                  {`${first.name} to ${second.name.toLowerCase()}`}
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {spec.measurements.map((measurement, row) => (
              <tr key={`${measurement.code}-${row}`} className="border-b border-line-soft last:border-b-0">
                {/* Pinned while the table scrolls sideways on phones. */}
                <th scope="row" className={cx(CELL, "sticky left-0 z-10 bg-card text-left font-normal")}>
                  <span className="font-mono text-13 text-indigo">{measurement.code}</span>{" "}
                  <span>{measurement.name || "Unnamed point"}</span>
                </th>
                <td className={cx(CELL, "text-right font-mono text-13")}>
                  {checksFor(0, row).spec === null ? <span className="font-sans text-12 whitespace-nowrap text-ink-2">No spec</span> : formatCm(checksFor(0, row).spec as number)}
                </td>
                <td className={cx(CELL, "text-right font-mono text-13")}>{`±${formatCm(checksFor(0, row).tolerance)}`}</td>
                {columns.map((fitting, index) => {
                  const check = checksFor(index, row);
                  const text = textOf(fitting, drafts[fitting.id], measurement.code);
                  const problemId = `${noteId}-${fitting.id}-${row}`;
                  const invalid = unreadable(text);
                  return (
                    <td key={fitting.id} className={CELL}>
                      <div className="flex flex-col gap-1">
                        <input
                          type="text"
                          inputMode="decimal"
                          autoComplete="off"
                          aria-label={`${fitting.name}, ${measurement.name || measurement.code}, measured in cm`}
                          aria-invalid={invalid || undefined}
                          aria-describedby={invalid ? problemId : undefined}
                          value={text}
                          placeholder="cm"
                          onChange={(event) => onMeasure(fitting, measurement.code, event.target.value)}
                          className="h-11 w-[84px] border border-ink bg-card px-2.5 text-right font-mono text-14 text-ink transition-colors placeholder:text-chalk"
                        />
                        {invalid ? (
                          <span id={problemId} className="flex items-start gap-1 text-12 leading-[1.35] font-semibold text-ink">
                            <CircleAlert size={13} strokeWidth={1.75} aria-hidden className="mt-px shrink-0" />
                            Type a measurement in cm
                          </span>
                        ) : check.status === "no_spec" ? (
                          // Saved, with nothing to check it against yet.
                          <span className="text-12 leading-[1.35] text-ink-2">No spec to check</span>
                        ) : (
                          <PointResult check={check} />
                        )}
                      </div>
                    </td>
                  );
                })}
                {comparison ? (
                  <td className={CELL}>
                    <Movement point={comparison.points[row]} />
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <p id={noteId} className="flex items-start gap-1.5 text-13 leading-normal text-ink-2">
          <Info size={14} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0 text-info" />
          Checked as you type and saved with each fitting, in cm on the toile.
        </p>
        <SaveStatus state={saveState} />
      </div>
    </section>
  );
}

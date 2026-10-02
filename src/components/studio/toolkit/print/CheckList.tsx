"use client";

import { Check, CircleX, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "@/lib/cx";
import { summarizeChecks, type CheckFix, type CheckStatus, type PreflightCheck } from "@/lib/preflight";

// The print check list (RepeatMaker.dc.html:93-107, PrintStudio.dc.html:69-78): "Print check"
// with the summary on its baseline, then each check's name and what it found. The mockups
// mark a result with a 10px dot; docs/DESIGN_SYSTEM.md ("Status colors") asks for its level
// as an icon and in words, so color never carries it alone: a lucide icon in the status color
// (Check, TriangleAlert, CircleX, Info), the level read out before the name, and the summary
// counting the levels ("2 things to fix: 1 error, 1 warning") in the color of the worst one.
// Warning text uses warning-ink; the amber itself is for icons only (3.2:1).
//
// A check the engine can fix in one click shows its fix as a button under it (the mockup's
// "Add 3 mm bleed for me", PrintStudio.dc.html:77), when the tool passes onFix. Results stay
// in the plan's order, so a row does not jump while a slider moves.

const ICON: Record<CheckStatus, LucideIcon> = { pass: Check, warning: TriangleAlert, error: CircleX, info: Info };
const ICON_COLOR: Record<CheckStatus, string> = {
  pass: "text-success",
  warning: "text-warning",
  error: "text-error",
  info: "text-info",
};
const SPOKEN: Record<CheckStatus, string> = { pass: "Passed", warning: "Warning", error: "Error", info: "Note" };
const TONE = { success: "text-success", warning: "text-warning-ink", error: "text-error" } as const;

export interface CheckListProps extends Omit<ComponentProps<"section">, "children"> {
  checks: readonly PreflightCheck[];
  /** While the check runs again after a change: the list dims. */
  pending?: boolean;
  /** What to show before there is anything to check. */
  empty?: ReactNode;
  /** Applies a one-click fix; without it, fixes are not offered. */
  onFix?: (fix: CheckFix, check: PreflightCheck) => void;
  /** A fix the tool cannot apply here (left out of the buttons). */
  canFix?: (fix: CheckFix) => boolean;
  /** The heading level: h2 in a pane. */
  headingId?: string;
}

export function CheckList({
  checks,
  pending = false,
  empty,
  onFix,
  canFix = () => true,
  headingId,
  className,
  ...props
}: CheckListProps) {
  const summary = summarizeChecks(checks);
  const hasChecks = checks.length > 0;
  return (
    <section aria-labelledby={headingId} className={cx("flex flex-col gap-2.5", className)} {...props}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={headingId} className="text-16 font-semibold">
          Print check
        </h2>
        {/* Announced when the result changes; the list only dims while it runs again, so a
            dragged slider does not read out "checking" at every step. */}
        <p aria-live="polite" className={cx("text-right text-13 font-semibold", hasChecks ? TONE[summary.tone] : "text-ink-2")}>
          {hasChecks ? summary.label : ""}
        </p>
      </div>
      {hasChecks ? (
        <ul className={cx("flex flex-col gap-2.5 transition-opacity", pending && "opacity-60")}>
          {checks.map((check) => {
            const Icon = ICON[check.status];
            const fix = check.fix && onFix && canFix(check.fix) ? check.fix : null;
            return (
              <li key={check.id} className="flex items-start gap-2.5">
                <Icon size={16} strokeWidth={1.75} aria-hidden className={cx("mt-0.5 shrink-0", ICON_COLOR[check.status])} />
                <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
                  <p className="text-14 font-semibold">
                    <span className="sr-only">{SPOKEN[check.status]}: </span>
                    {check.title}
                  </p>
                  <p className="text-13 leading-[1.45] text-ink-2">{check.message}</p>
                  {fix ? (
                    <button
                      type="button"
                      onClick={() => onFix?.(fix, check)}
                      className="touch-target mt-1.5 inline-flex h-10 cursor-pointer items-center rounded-full border border-indigo bg-card px-3.5 text-13 font-semibold whitespace-nowrap text-indigo transition-colors hover:bg-indigo-soft"
                    >
                      {fix.label}
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        (empty ?? null)
      )}
    </section>
  );
}

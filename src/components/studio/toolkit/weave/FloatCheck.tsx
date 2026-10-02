"use client";

import { Check, TriangleAlert } from "lucide-react";
import { cx } from "@/lib/cx";
import type { FloatCheck as FloatCheckResult } from "@/lib/weave";
import { Stepper } from "./Stepper";

// The float check under the settings (WeaveStudio.dc.html:91-94): the engine's title and
// message (checkFloats), "Longest float: 3 threads" and what it means. A check result, so it
// takes the status colors (docs/DESIGN_SYSTEM.md) where the mockup puts its 10px dot: success
// when the floats hold, warning when one is too long or a thread never interlaces. The title
// stays ink, as the mockup draws it. Never color alone: the status shows as an icon (the
// design system's rule for every check result, so the dot becomes Check or TriangleAlert) and
// in the words. The title is announced as it changes, so a student editing by keyboard hears
// the result of each cell. "Show on the drawdown" outlines the float; the limit (7 by default,
// docs/BRANCH_AI_PLAN.md §4.3) can be set for a cloth that takes longer floats.

export interface FloatCheckProps {
  check: FloatCheckResult;
  showing: boolean;
  onShowingChange: (showing: boolean) => void;
  limit: number;
  onLimitChange: (limit: number) => void;
}

const threads = (n: number) => `${n} thread${n === 1 ? "" : "s"}`;

export function FloatCheck({ check, showing, onShowingChange, limit, onLimitChange }: FloatCheckProps) {
  const ok = check.level === "ok";
  const Icon = ok ? Check : TriangleAlert;
  return (
    <section aria-label="Float check" className="flex items-start gap-2.5 border border-line bg-card p-3">
      <Icon
        size={16}
        strokeWidth={1.75}
        aria-hidden
        className={cx("mt-0.5 shrink-0", ok ? "text-success" : "text-warning")}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p aria-live="polite" aria-atomic="true" className="flex flex-col gap-0.5">
          <span className="text-14 font-semibold text-ink">
            <span className="sr-only">{ok ? "Fine: " : "Warning: "}</span>
            {check.title}
          </span>
          <span className="text-13 leading-[1.45] text-ink-2">{check.message}</span>
        </p>
        {check.warp && check.weft ? (
          <p className="pt-1 font-mono text-12 whitespace-pre-wrap text-chalk">
            Warp {threads(check.warp.length)} | Weft {threads(check.weft.length)}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2">
          {check.worst ? (
            <button
              type="button"
              aria-pressed={showing}
              onClick={() => onShowingChange(!showing)}
              className="touch-target cursor-pointer text-13 font-semibold text-indigo transition-colors hover:text-indigo-hover"
            >
              {showing ? "Hide on the drawdown" : "Show on the drawdown"}
            </button>
          ) : null}
          <Stepper
            label="Limit"
            value={limit}
            min={2}
            max={24}
            onChange={onLimitChange}
            decreaseLabel="Lower the float limit"
            increaseLabel="Raise the float limit"
            className="[&_output]:min-w-7 [&_button]:size-8"
          />
        </div>
      </div>
    </section>
  );
}

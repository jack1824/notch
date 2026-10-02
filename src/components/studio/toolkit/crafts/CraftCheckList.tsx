"use client";

import { Check, CircleX, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { cx } from "@/lib/cx";
import { checksSummary, type CheckLevel, type CraftCheck } from "@/lib/crafts";
import { worstLevel, type WorstLevel } from "./model";

// The craft study's portfolio check (the engine's craftChecks): what still has to change before
// the study can go on the portfolio as a chapter. Check results take the status colors
// (docs/DESIGN_SYSTEM.md): each shows its level as an icon and in words, and the summary line
// takes the color of the worst level present. A check points at its field: choosing it opens
// the field's tab and puts the cursor there.

const LEVEL: Record<WorstLevel, { icon: LucideIcon; text: string; word: string }> = {
  error: { icon: CircleX, text: "text-error", word: "To fix" },
  warning: { icon: TriangleAlert, text: "text-warning-ink", word: "To check" },
  info: { icon: Info, text: "text-info", word: "Note" },
  ok: { icon: Check, text: "text-success", word: "Ready" },
};

const ICON_COLOR: Record<CheckLevel, string> = { error: "text-error", warning: "text-warning", info: "text-info" };

/** "13 things to fix", or "Ready for your portfolio, 1 thing to check". */
export function summaryLine(checks: readonly CraftCheck[]): string {
  const summary = checksSummary(checks);
  const warnings = checks.filter((check) => check.level === "warning").length;
  if (checks.some((check) => check.level === "error") || warnings === 0) return summary;
  return `${summary}, ${warnings} ${warnings === 1 ? "thing" : "things"} to check`;
}

export function CheckSummary({ checks, className }: { checks: readonly CraftCheck[]; className?: string }) {
  const level = LEVEL[worstLevel(checks.filter((check) => check.level !== "info"))];
  const Icon = level.icon;
  return (
    <p className={cx("flex items-start gap-2 text-14 font-semibold", level.text, className)}>
      <Icon size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
      {summaryLine(checks)}
    </p>
  );
}

export interface CraftCheckListProps {
  checks: readonly CraftCheck[];
  onGo: (check: CraftCheck) => void;
  /** Show this many, with "Show all" for the rest. */
  limit?: number;
  className?: string;
}

export function CraftCheckList({ checks, onGo, limit, className }: CraftCheckListProps) {
  const [all, setAll] = useState(false);
  const shown = limit && !all ? checks.slice(0, limit) : checks;
  if (checks.length === 0) return null;
  return (
    <div className={cx("flex flex-col gap-1", className)}>
      <ul className="flex flex-col">
        {shown.map((check) => {
          const Icon = LEVEL[check.level].icon;
          return (
            <li key={check.id}>
              <button
                type="button"
                onClick={() => onGo(check)}
                className="flex w-full cursor-pointer items-start gap-2 py-1.5 text-left text-13 leading-[1.45] text-ink transition-colors hover:text-indigo pointer-coarse:min-h-11"
              >
                <Icon
                  size={14}
                  strokeWidth={1.75}
                  aria-hidden
                  className={cx("mt-0.5 shrink-0", ICON_COLOR[check.level])}
                />
                <span>
                  <span className="sr-only">{LEVEL[check.level].word}: </span>
                  {check.message}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {limit && checks.length > limit ? (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="touch-target self-start cursor-pointer text-13 font-semibold text-indigo hover:text-indigo-hover"
        >
          {all ? "Show fewer" : `Show all ${checks.length}`}
        </button>
      ) : null}
    </div>
  );
}

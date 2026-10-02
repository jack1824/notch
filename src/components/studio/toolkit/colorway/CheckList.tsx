import { Check, CircleX, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import { sortByStatus, summarizeChecks, type CheckStatus, type PreflightCheck } from "@/lib/preflight";
import { cx } from "@/lib/cx";

// The print check before an export (docs/SCREENS.md §26: "Every export shows its preflight
// results before the file is made"). Each result shows its level as an icon and in words, so
// color never carries it alone (docs/DESIGN_SYSTEM.md, Status colors); the summary line takes
// the color of the worst level ("Ready to print", "1 thing to fix: 1 warning"). Status colors
// are for check results only, and only here.

const ICON: Record<CheckStatus, LucideIcon> = {
  pass: Check,
  info: Info,
  warning: TriangleAlert,
  error: CircleX,
};
const ICON_TONE: Record<CheckStatus, string> = {
  pass: "text-success",
  info: "text-info",
  warning: "text-warning",
  error: "text-error",
};
const LEVEL: Record<CheckStatus, string> = {
  pass: "Passed",
  info: "Note",
  warning: "Warning",
  error: "Error",
};
const SUMMARY_TONE = {
  success: "text-success",
  warning: "text-warning-ink",
  error: "text-error",
} as const;

export interface CheckListProps {
  checks: readonly PreflightCheck[];
  /** Names the list for screen readers: "Print check for the colorway sheet". */
  label: string;
  className?: string;
}

export function CheckList({ checks, label, className }: CheckListProps) {
  const summary = summarizeChecks(checks);
  return (
    <section aria-label={label} className={cx("flex flex-col gap-2.5", className)}>
      <p className="flex items-baseline justify-between gap-3">
        <span className="text-14 font-semibold text-ink">Print check</span>
        <span className={cx("text-13 font-semibold", SUMMARY_TONE[summary.tone])}>{summary.label}</span>
      </p>
      <ul className="flex flex-col">
        {sortByStatus(checks).map((check) => {
          const Icon = ICON[check.status];
          return (
            <li key={check.id} className="flex gap-2.5 border-t border-line py-2">
              <Icon size={16} strokeWidth={1.75} aria-hidden className={cx("mt-0.5 shrink-0", ICON_TONE[check.status])} />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-13 font-semibold text-ink">
                  <span className="sr-only">{LEVEL[check.status]}: </span>
                  {check.title}
                </span>
                <span className="text-13 leading-normal text-ink-2">{check.message}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

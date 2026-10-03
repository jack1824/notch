"use client";

import { CircleAlert, Info, TriangleAlert } from "lucide-react";
import type { TechnicalCheckerOutput } from "@/lib/ai/capabilities/technical-checker";
import { cx } from "@/lib/cx";
import { LoggedNote, RevealResult } from "./ResultParts";
import { noteLabel, useStageNotes } from "./useStageNotes";

// The technical check's result (docs/BRANCH_AI_PLAN.md §7.2, technical_checker): Notch's own
// checks first, at the severity the rule gave them, each with the Assistant's plain-words
// explanation and fix when it wrote one, then what the Assistant noticed that the rules
// missed, marked as its own. Severity is a word and an icon, never a color alone. "Add to stage
// notes" puts the list there as the Assistant's; nothing in the tech pack or repeat changes.

export interface TechnicalCheckResultProps {
  output: TechnicalCheckerOutput;
  actionId: string | null;
  cached: boolean;
  projectId: string;
  /** The stage to add notes to; null adds to the stage the check was asked from. */
  stage: string | null;
  className?: string;
}

type Issue = TechnicalCheckerOutput["issues"][number];

const SEVERITY: Record<Issue["severity"], { label: string; icon: typeof Info; tone: string }> = {
  error: { label: "Fix before it goes out", icon: CircleAlert, tone: "text-error" },
  warning: { label: "Check", icon: TriangleAlert, tone: "text-warning" },
  info: { label: "Note", icon: Info, tone: "text-info" },
};

function issueText(issue: Issue): string {
  const where = issue.location ? `${issue.location}: ` : "";
  return [`${where}${issue.finding}`, issue.explanation, issue.suggested_fix ? `Fix: ${issue.suggested_fix}` : null].filter(Boolean).join(" ");
}

/** The whole list as stage notes: "Technical check (Assistant):" and one line per issue. */
function listText(issues: readonly Issue[]): string {
  return ["Technical check (Assistant):", ...issues.map((issue) => `- ${SEVERITY[issue.severity].label}. ${issueText(issue)}`)].join("\n");
}

export function TechnicalCheckResult({ output, actionId, cached, projectId, stage, className }: TechnicalCheckResultProps) {
  const notes = useStageNotes({ projectId, actionId, stage });
  const fromRules = output.issues.filter((issue) => issue.from === "rule");
  const fromAssistant = output.issues.filter((issue) => issue.from === "assistant");
  const text = listText(output.issues);
  const state = notes.stateOf("all", text);

  return (
    <RevealResult id={actionId ?? "technical-check"} className={cx("flex flex-col", className)}>
      {output.issues.length === 0 ? (
        <p data-result-part className="border-t border-line py-3 text-14">
          Every check passed, and the Assistant found nothing the rules missed.
        </p>
      ) : null}
      {fromRules.length > 0 ? (
        <section data-result-part className="flex flex-col border-t border-line pt-3">
          <h3 className="text-14 font-semibold">Notch&apos;s checks</h3>
          <IssueList issues={fromRules} toned />
        </section>
      ) : null}
      {fromAssistant.length > 0 ? (
        <section data-result-part className="flex flex-col border-t border-line pt-3">
          <h3 className="text-14 font-semibold">What the rules missed</h3>
          <p className="text-13 text-ink-2">From the Assistant: check these against your work.</p>
          <IssueList issues={fromAssistant} toned={false} />
        </section>
      ) : null}
      {output.issues.length > 0 && notes.canAdd ? (
        <div data-result-part className="flex flex-wrap items-center gap-x-3 border-t border-line pt-3">
          <button
            type="button"
            onClick={state === "idle" ? () => void notes.add("all", text) : undefined}
            aria-disabled={state !== "idle" || undefined}
            className={cx(
              "h-9 text-13 font-semibold transition-colors touch-target",
              state === "idle" ? "cursor-pointer text-indigo hover:underline" : "cursor-default text-ink-2",
            )}
          >
            {noteLabel(state)}
          </button>
          <span className="text-13 text-ink-2">Nothing in your work changes.</span>
        </div>
      ) : null}
      <LoggedNote cached={cached} />
    </RevealResult>
  );
}

/** `toned`: Notch's own results wear the status colors; the Assistant's stay in the calm Studio ink (docs/DESIGN_SYSTEM.md, "AI output"). */
function IssueList({ issues, toned }: { issues: readonly Issue[]; toned: boolean }) {
  return (
    <ul className="flex flex-col">
      {issues.map((issue, index) => {
        const severity = SEVERITY[issue.severity];
        const Icon = severity.icon;
        // A rule's own sentence often starts with where it is ("D, sleeve length has no value"): say it once.
        const place = issue.location && !issue.finding.toLowerCase().startsWith(`${issue.location.split(",")[0].toLowerCase()},`) ? issue.location : null;
        return (
          <li key={`${issue.rule_id ?? "a"}-${index}`} className="flex gap-2.5 border-b border-line py-2.5 last:border-b-0">
            <Icon size={16} strokeWidth={1.75} aria-hidden className={cx("mt-0.5 shrink-0", toned ? severity.tone : "text-ink-2")} />
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-12 text-ink-2">
                <span className="font-semibold text-ink">{severity.label}</span>
                {place ? `, ${place}` : null}
              </span>
              <p className="text-14 leading-normal break-words">{issue.finding}</p>
              {issue.explanation ? <p className="text-13 leading-normal text-ink-2">{issue.explanation}</p> : null}
              {issue.suggested_fix ? (
                <p className="border-l-2 border-line pl-3 text-13 leading-normal">
                  <span className="font-semibold">Fix: </span>
                  {issue.suggested_fix}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

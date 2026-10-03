"use client";

import { useState } from "react";
import { AssistantButton } from "@/components/studio/assistant/AssistantButton";
import { AssistantMark } from "@/components/studio/assistant/AssistantMark";
import { announceAllowance, callAssistant } from "@/components/studio/assistant/client";
import { ProblemState, WorkingState } from "@/components/studio/assistant/ResultParts";
import { TechnicalCheckResult } from "@/components/studio/assistant/TechnicalCheckResult";
import type { TechnicalCheckerOutput } from "@/lib/ai/capabilities/technical-checker";
import type { AssistantReply } from "@/lib/ai-server/reply";
import { cx } from "@/lib/cx";

// The technical check where the work is (docs/BRANCH_AI_PLAN.md §7.2, technical_checker): under
// the tech pack builder, and in the Fit Log for a look with a tech pack. Notch's own checks run
// first (missing fields, grading, the bill of materials, callouts, each fitting against the
// spec) and the Assistant explains them and adds what the rules missed, through
// /api/ai/technical_checker. It reads the work as saved; `busy` holds the question while a
// save is on its way. The result can go to the stage's notes; nothing in the work changes.

export interface TechnicalCheckPanelProps {
  projectId: string;
  subject: "tech_pack" | "repeat";
  /** A look of the range plan: its fittings are checked against the pack too. */
  lookNo?: number | null;
  repeatId?: string | null;
  /** "Check this tech pack" */
  actionLabel: string;
  /** One line on what is read. */
  description: string;
  /** A save is on its way: the check waits (the button says why). */
  busy?: boolean;
  id?: string;
  className?: string;
}

type Run =
  | { status: "idle" }
  | { status: "working" }
  | { status: "done"; output: TechnicalCheckerOutput; actionId: string | null; cached: boolean }
  | { status: "problem"; message: string; retry: boolean };

const NO_RETRY = new Set(["off", "allowance_used", "needs_input", "not_found", "forbidden", "bad_request", "invalid_input"]);

export function TechnicalCheckPanel({ projectId, subject, lookNo = null, repeatId = null, actionLabel, description, busy = false, id = "technical-check", className }: TechnicalCheckPanelProps) {
  const [run, setRun] = useState<Run>({ status: "idle" });

  async function check() {
    if (busy) return;
    setRun({ status: "working" });
    const reply: AssistantReply<TechnicalCheckerOutput> = await callAssistant("technical_checker", { projectId, subject, lookNo, repeatId });
    announceAllowance(reply.allowance);
    if (!reply.ok) {
      setRun({ status: "problem", message: reply.message, retry: !NO_RETRY.has(reply.failure) });
      return;
    }
    setRun({ status: "done", output: reply.output, actionId: reply.actionId, cached: reply.cached });
  }

  const button = (label: string) => (
    <AssistantButton onClick={() => void check()} aria-disabled={busy || undefined} aria-describedby={busy ? `${id}-busy` : undefined} className="self-start">
      {label}
    </AssistantButton>
  );

  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cx("flex flex-col gap-2 border border-dashed border-line bg-card p-4", className)}>
      <div className="flex items-center gap-2">
        <AssistantMark size={14} />
        <h2 id={`${id}-title`} className="text-16 font-semibold">
          Technical check
        </h2>
        <span className="ml-auto text-13 text-ink-2">Assistant</span>
      </div>
      {run.status === "done" ? (
        <>
          <TechnicalCheckResult output={run.output} actionId={run.actionId} cached={run.cached} projectId={projectId} stage={null} />
          <div className="pt-1">{button("Check again")}</div>
        </>
      ) : run.status === "working" ? (
        <WorkingState label="Checking" />
      ) : run.status === "problem" ? (
        <ProblemState message={run.message} onRetry={run.retry ? () => void check() : undefined} />
      ) : (
        <>
          <p className="text-13 leading-normal text-ink-2">{description}</p>
          {button(actionLabel)}
        </>
      )}
      {busy ? (
        <p id={`${id}-busy`} className="text-12 text-ink-2">
          Saving your changes first.
        </p>
      ) : null}
    </section>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { AssistantButton } from "@/components/studio/assistant/AssistantButton";
import { AssistantMark } from "@/components/studio/assistant/AssistantMark";
import { announceAllowance, callAssistant } from "@/components/studio/assistant/client";
import { RangeCriticResult } from "@/components/studio/assistant/RangeCriticResult";
import { ProblemState, WorkingState } from "@/components/studio/assistant/ResultParts";
import type { SaveState } from "@/components/studio/tech-pack/autosave";
import type { RangeCriticOutput } from "@/lib/ai/capabilities/range-critic";
import type { AssistantReply } from "@/lib/ai-server/reply";

// "Ask the Range Critic" (RangePlanner.dc.html:62-73; docs/DESIGN_SYSTEM.md, "AI actions"):
// the Assistant's part of the Range Critic panel, under the counted notes. It reads the plan
// as saved (the route reads the store), so a change still waiting to save is sent first and
// the question goes once the save lands. Its observations, with "Add to stage notes" and
// "Dismiss", come from the range_critic route (/api/ai/range_critic); the sketches are read
// when a vision model is configured. "Ask again" asks with the plan as it is then.

export interface AskRangeCriticProps {
  projectId: string;
  lookCount: number;
  /** The planner's autosave: the critic reads the store, so it waits for "saved". */
  saveState: SaveState;
  onFlush: () => void;
}

type Run =
  | { status: "idle" }
  | { status: "waiting" }
  | { status: "working" }
  | { status: "done"; output: RangeCriticOutput; actionId: string | null; cached: boolean }
  | { status: "problem"; message: string; retry: boolean };

const NO_RETRY = new Set(["off", "allowance_used", "needs_input", "not_found", "forbidden", "bad_request", "invalid_input"]);

export function AskRangeCritic({ projectId, lookCount, saveState, onFlush }: AskRangeCriticProps) {
  const [run, setRun] = useState<Run>({ status: "idle" });
  const saved = saveState === "idle" || saveState === "saved";
  // The waiting question has gone: a later save while it is answered does not send it again.
  const sentWaiting = useRef(false);

  /** Sends the question; its first state change comes with the answer (the caller shows the wait). */
  async function send() {
    const reply: AssistantReply<RangeCriticOutput> = await callAssistant("range_critic", { projectId, request: null });
    announceAllowance(reply.allowance);
    if (!reply.ok) {
      setRun({ status: "problem", message: reply.message, retry: !NO_RETRY.has(reply.failure) });
      return;
    }
    setRun({ status: "done", output: reply.output, actionId: reply.actionId, cached: reply.cached });
  }

  function start() {
    if (saved) {
      setRun({ status: "working" });
      void send();
      return;
    }
    // The plan has a change on its way: send it now, and ask once it is saved.
    sentWaiting.current = false;
    setRun({ status: "waiting" });
    onFlush();
  }

  // A question waiting for the save goes when the save lands (a failed save says so below).
  useEffect(() => {
    if (run.status !== "waiting" || !saved || sentWaiting.current) return;
    sentWaiting.current = true;
    void send();
    // send is recreated each render; the effect follows the save only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.status, saved]);
  const saveFailed = run.status === "waiting" && saveState === "failed";

  return (
    <section aria-labelledby="ask-range-critic" className="flex flex-col gap-2 border border-dashed border-line p-4">
      <div className="flex items-center gap-2">
        <AssistantMark size={14} />
        <h3 id="ask-range-critic" className="text-14 font-semibold">
          Questions from the Assistant
        </h3>
        <span className="ml-auto text-13 text-ink-2">Assistant</span>
      </div>

      {run.status === "done" ? (
        <>
          <RangeCriticResult output={run.output} actionId={run.actionId} cached={run.cached} projectId={projectId} stage={null} lookCount={lookCount} />
          <AssistantButton onClick={start} className="mt-1 self-start">
            Ask again
          </AssistantButton>
        </>
      ) : saveFailed ? (
        <ProblemState message="Your plan did not save, so the Range Critic cannot read it yet. Try again." onRetry={start} />
      ) : run.status === "working" || run.status === "waiting" ? (
        <WorkingState label={run.status === "waiting" ? "Saving your plan first" : "Reading your range"} />
      ) : run.status === "problem" ? (
        <ProblemState message={run.message} onRetry={run.retry ? start : undefined} />
      ) : (
        <>
          <p className="text-13 leading-normal text-ink-2">
            The Assistant reads your plan, and your sketches when it can, and asks about cohesion, proportion and silhouette, as
            questions for you. Nothing in the plan changes.
          </p>
          <AssistantButton onClick={start} className="self-start">
            Ask the Range Critic
          </AssistantButton>
        </>
      )}
    </section>
  );
}

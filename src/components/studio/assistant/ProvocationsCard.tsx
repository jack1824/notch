"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import type { ProvocationsOutput, ProvocationType } from "@/lib/ai/capabilities/provocations";
import { ConfirmFooter, LoggedNote, RevealResult } from "./ResultParts";
import { noteLabel, useStageNotes } from "./useStageNotes";

// Provocations' result (docs/BRANCH_AI_PLAN.md §7.2): 5 to 8 prompts to think and sketch with,
// each a question, constraint, combination or reversal from the student's own references. She
// ticks the ones worth keeping and adds them to the stage's notes, one per line, recorded as
// the Assistant's (useStageNotes), or copies them. The Brief stage keeps the faculty's brief,
// so there they are copied only.

const TYPE_LABEL: Record<ProvocationType, string> = {
  question: "Question",
  constraint: "Constraint",
  combination: "Combination",
  reversal: "Reversal",
};

export interface ProvocationsCardProps {
  output: ProvocationsOutput;
  actionId: string | null;
  cached: boolean;
  projectId: string;
  /** The stage the drawer is in: "Add to stage notes" adds there. */
  stage: { key: string; label: string };
  onDismiss: () => void;
}

export function ProvocationsCard({ output, actionId, cached, projectId, stage, onDismiss }: ProvocationsCardProps) {
  const { toast } = useToast();
  const headingId = useId();
  const [kept, setKept] = useState<Set<number>>(() => new Set());
  const notes = useStageNotes({ projectId, actionId, stage: stage.key });
  const canAdd = notes.canAdd && stage.key !== "brief";
  const text = output.provocations
    .filter((_, index) => kept.has(index))
    .map((provocation) => `- ${provocation.text}`)
    .join("\n");
  const noteState = notes.stateOf("ticked", text);
  const count = kept.size === 1 ? "1 provocation" : `${kept.size} provocations`;

  async function copy() {
    if (kept.size === 0) return;
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: kept.size === 1 ? "Provocation copied" : `${kept.size} provocations copied` });
    } catch {
      toast({ title: "Could not copy. Select the text and copy it yourself." });
    }
  }

  return (
    <RevealResult id={actionId ?? "provocations"} className="flex flex-col">
      {/* A group under the section rule, like every other result section (a legend would sit on the rule). */}
      <div data-result-part role="group" aria-labelledby={headingId} className="flex flex-col gap-2 border-t border-line py-3">
        <h3 id={headingId} className="pb-1 text-14 font-semibold">
          Tick the ones worth keeping
        </h3>
        {output.provocations.map((provocation, index) => (
          <label key={`${provocation.type}-${provocation.text}`} className="flex min-h-11 cursor-pointer items-start gap-2.5 py-1">
            <input
              type="checkbox"
              checked={kept.has(index)}
              onChange={() =>
                setKept((current) => {
                  const next = new Set(current);
                  if (next.has(index)) next.delete(index);
                  else next.add(index);
                  return next;
                })
              }
              className="mt-0.5 size-4.5 shrink-0 cursor-pointer accent-indigo"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-12 text-ink-2">{TYPE_LABEL[provocation.type]}</span>
              <span className="text-14 leading-[1.45]">{provocation.text}</span>
            </span>
          </label>
        ))}
      </div>

      <LoggedNote cached={cached} />

      {canAdd ? (
        <ConfirmFooter
          onDismiss={onDismiss}
          note={noteState === "added" ? `In your ${stage.label} notes, marked as the Assistant's.` : "Nothing is added until you confirm"}
          accept={
            <Button
              variant="primary"
              size="md"
              onClick={() => void notes.add("ticked", text)}
              aria-disabled={kept.size === 0 || noteState !== "idle" || undefined}
              className="w-full"
            >
              {kept.size === 0 ? "Tick the ones to add" : noteState === "idle" ? `Add ${count} to stage notes` : noteLabel(noteState)}
            </Button>
          }
          extra={
            kept.size > 0 ? (
              <button
                type="button"
                onClick={copy}
                className="touch-target h-9 cursor-pointer text-13 font-semibold text-ink-2 transition-colors hover:text-ink"
              >
                Copy {count}
              </button>
            ) : null
          }
        />
      ) : (
        <ConfirmFooter
          onDismiss={onDismiss}
          note="Nothing is added to your project. Copy the ones you ticked to keep them."
          accept={
            <Button variant="primary" size="md" onClick={copy} aria-disabled={kept.size === 0} className="w-full">
              {kept.size === 0 ? "Copy the ones you tick" : `Copy ${count}`}
            </Button>
          }
        />
      )}
    </RevealResult>
  );
}

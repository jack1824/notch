"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import type { ProvocationsOutput, ProvocationType } from "@/lib/ai/capabilities/provocations";
import { ConfirmFooter, LoggedNote, RevealResult } from "./ResultParts";

// Provocations' result (docs/BRANCH_AI_PLAN.md §7.2): 5 to 8 prompts to think and sketch with,
// each a question, constraint, combination or reversal from the student's own references. She
// ticks the ones worth keeping and copies them, one per line. Nothing is added to her project:
// a stage's notes have no editor in the Workbench yet (see WritingCard).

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
  onDismiss: () => void;
}

export function ProvocationsCard({ output, actionId, cached, onDismiss }: ProvocationsCardProps) {
  const { toast } = useToast();
  const headingId = useId();
  const [kept, setKept] = useState<Set<number>>(() => new Set());

  async function copy() {
    if (kept.size === 0) return;
    const text = output.provocations
      .filter((_, index) => kept.has(index))
      .map((provocation) => `- ${provocation.text}`)
      .join("\n");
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

      <ConfirmFooter
        onDismiss={onDismiss}
        note="Nothing is added to your project. Copy the ones you ticked to keep them."
        accept={
          <Button variant="primary" size="md" onClick={copy} aria-disabled={kept.size === 0} className="w-full">
            {kept.size === 0 ? "Copy the ones you tick" : kept.size === 1 ? "Copy 1 provocation" : `Copy ${kept.size} provocations`}
          </Button>
        }
      />
    </RevealResult>
  );
}

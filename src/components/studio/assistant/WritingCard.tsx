"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { TextArea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import type { WritingOutput } from "@/lib/ai/capabilities/writing";
import { ConfirmFooter, LoggedNote, ResultLine, ResultSection, RevealResult } from "./ResultParts";
import { noteLabel, useStageNotes } from "./useStageNotes";

// Writing help's result (docs/BRANCH_AI_PLAN.md §7.2; docs/SCREENS.md §13): one draft in the
// student's voice, in a field she edits, marked "Draft" until she does; what it was based on
// (exact quotes from her notes, checked by code); and what her notes do not support yet.
// Placeholders such as [as told by the artisan] stay for her to fill in.
//
// "Add to stage notes" puts the text as she left it at the end of the stage's notes, recorded
// as the Assistant's (useStageNotes; every stage has its notes editor in the Workbench), and
// marks the AI log row applied. "Copy draft" copies it instead. The Brief stage keeps the
// faculty's brief, so there the draft is copied only.

export interface WritingCardProps {
  output: WritingOutput;
  actionId: string | null;
  cached: boolean;
  /** Labels of the notes it may quote, by ref ("mood" is "Mood and color"). */
  noteLabel: (kind: string, ref: string) => string;
  projectId: string;
  /** The stage the drawer is in: "Add to stage notes" adds there. */
  stage: { key: string; label: string };
  onDismiss: () => void;
}

function words(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

export function WritingCard({ output, actionId, cached, noteLabel: labelOf, projectId, stage, onDismiss }: WritingCardProps) {
  const { toast } = useToast();
  const notes = useStageNotes({ projectId, actionId, stage: stage.key });
  const canAdd = notes.canAdd && stage.key !== "brief";
  const fieldId = useId();
  const [text, setText] = useState(output.draft);
  const noteState = notes.stateOf("draft", text);
  const [copied, setCopied] = useState(false);
  const edited = text.trim() !== output.draft.trim();

  async function copy() {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast({ title: "Draft copied" });
    } catch {
      toast({ title: "Could not copy. Select the text and copy it yourself." });
    }
  }

  return (
    <RevealResult id={actionId ?? "writing"} className="flex flex-col">
      <section data-result-part className="flex flex-col gap-2 border-t border-line py-3">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={fieldId} className="text-14 font-semibold">
            {edited ? "Your edit" : "Draft"}
          </label>
          <span className="font-mono text-11 text-ink-2">{words(text)} words</span>
        </div>
        <TextArea
          id={fieldId}
          value={text}
          rows={9}
          onChange={(event) => {
            setText(event.target.value);
            setCopied(false);
          }}
          className="text-14 leading-[1.55]"
        />
        {!edited ? <p className="text-12 text-ink-2">A draft from your notes. Change anything; it is yours once you edit it.</p> : null}
      </section>

      {output.based_on.length > 0 ? (
        <ResultSection title="Based on your notes">
          {output.based_on.map((basis) => (
            <ResultLine key={`${basis.kind}-${basis.ref}-${basis.quote}`}>
              &ldquo;{basis.quote}&rdquo; <span className="text-13 text-ink-2">{labelOf(basis.kind, basis.ref)}</span>
            </ResultLine>
          ))}
        </ResultSection>
      ) : null}

      {output.gaps.length > 0 ? (
        <ResultSection title="To add or check">
          {output.gaps.map((gap) => (
            <ResultLine key={gap}>{gap}</ResultLine>
          ))}
        </ResultSection>
      ) : null}

      {output.placeholders_kept.length > 0 ? (
        <ResultSection title="Left for you to fill in">
          {output.placeholders_kept.map((placeholder) => (
            <ResultLine key={placeholder}>{placeholder}</ResultLine>
          ))}
        </ResultSection>
      ) : null}

      <LoggedNote cached={cached} />

      {canAdd ? (
        <ConfirmFooter
          onDismiss={onDismiss}
          note={noteState === "added" ? `In your ${stage.label} notes, marked as the Assistant's.` : "Nothing is added until you confirm"}
          accept={
            <Button
              variant="primary"
              size="md"
              onClick={() => void notes.add("draft", text)}
              aria-disabled={!text.trim() || noteState !== "idle" || undefined}
              className="w-full"
            >
              {noteLabel(noteState)}
            </Button>
          }
          extra={
            <button
              type="button"
              onClick={copy}
              className="touch-target h-9 cursor-pointer text-13 font-semibold text-ink-2 transition-colors hover:text-ink"
            >
              {copied ? "Copied" : edited ? "Copy your edit" : "Copy draft"}
            </button>
          }
        />
      ) : (
        <ConfirmFooter
          onDismiss={onDismiss}
          note="Nothing is added to your project. Copy the draft to keep it."
          accept={
            <Button variant="primary" size="md" onClick={copy} aria-disabled={!text.trim()} className="w-full">
              {copied ? "Copied. Copy again" : edited ? "Copy your edit" : "Copy draft"}
            </Button>
          }
        />
      )}
    </RevealResult>
  );
}

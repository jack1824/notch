"use client";

import { useCallback, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { addAssistantToStageNotes } from "@/lib/ai-server/actions";
import { settle } from "@/lib/saving";

// "Add to stage notes" for an Assistant result (src/lib/ai-server/stage-notes.ts): what each
// part of a card has added this visit, by a key the card chooses (the whole draft, one
// observation), so its button says "Added to stage notes" and a second press adds nothing.
// The text added is kept: changed text can be added again. Saves through the server action
// with settle() and plain state, never inside a transition.

export type NoteState = "idle" | "adding" | "added";

export interface StageNotesTarget {
  projectId: string;
  actionId: string | null;
  /** The stage to add to; null adds to the stage the result was asked from. */
  stage: string | null;
}

export function useStageNotes(target: StageNotesTarget) {
  const { toast } = useToast();
  const [added, setAdded] = useState<Record<string, "adding" | string>>({});

  const stateOf = useCallback(
    (key: string, text: string): NoteState => (added[key] === "adding" ? "adding" : added[key] === text.trim() ? "added" : "idle"),
    [added],
  );

  const add = useCallback(
    async (key: string, text: string): Promise<boolean> => {
      const value = text.trim();
      if (!value || !target.actionId || added[key] === "adding" || added[key] === value) return false;
      setAdded((current) => ({ ...current, [key]: "adding" }));
      const result = await settle(addAssistantToStageNotes({ projectId: target.projectId, actionId: target.actionId, stage: target.stage, text: value }));
      if (!result.ok) {
        setAdded((current) => {
          const next = { ...current };
          delete next[key];
          return next;
        });
        toast({ title: result.error });
        return false;
      }
      setAdded((current) => ({ ...current, [key]: value }));
      toast({ title: `Added to the ${result.value.stageLabel} notes`, description: "Marked as the Assistant's. Edit it there like your own notes." });
      return true;
    },
    [added, target.actionId, target.projectId, target.stage, toast],
  );

  return { stateOf, add, canAdd: target.actionId !== null };
}

/** The button label for a note's state. */
export function noteLabel(state: NoteState): string {
  return state === "adding" ? "Adding" : state === "added" ? "Added to stage notes" : "Add to stage notes";
}

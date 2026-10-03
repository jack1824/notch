"use client";

import { useRef } from "react";
import { addStage, moveStage, removeStage, renameStage, skipStage } from "@/app/studio/stage-actions";
import type { ActionResult } from "@/app/studio/actions";
import { useToast } from "@/components/ui/Toast";
import type { WorkbenchStageView } from "@/lib/data/studio";
import { settle } from "@/lib/saving";
import { applyStageEdit, type StageEdit } from "./stage-edits";
import type { StageKey } from "./stage-state";
import { usePendingChanges } from "./usePendingChanges";

// The project's stages as the student edits their structure (docs/plans/round3/n1.md §4b):
// renames, skips and moves show at once over the saved stages (stage-edits.ts) while
// stage-actions.ts saves them; adding and removing a stage wait for the answer (the new
// stage's key; where the removed stage's pictures went). Every call runs after the one
// before it, so the server applies them in the order the student made them. A refused change
// goes back and a toast says why.

export interface StageEdits {
  /** The stages with every pending rename, skip and move applied. */
  stages: WorkbenchStageView[];
  rename: (key: StageKey, label: string) => Promise<boolean>;
  skip: (key: StageKey, skipped: boolean) => Promise<boolean>;
  move: (key: StageKey, toPosition: number) => Promise<boolean>;
  /** Resolves with the new stage's key, or null when it was refused. */
  add: (label: string, after: StageKey | null) => Promise<string | null>;
  /** Resolves with what moved to the references, or null when it was refused. */
  remove: (key: StageKey) => Promise<{ label: string; movedToReferences: number } | null>;
}

export function useStageEdits(projectId: string, saved: WorkbenchStageView[], epoch: unknown): StageEdits {
  const { toast } = useToast();
  const pending = usePendingChanges(saved, epoch, applyStageEdit);
  // The last call in line: each new one starts when it has settled.
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  function inLine<T>(call: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
    const next = queue.current.then(() => settle(call()));
    queue.current = next.catch(() => undefined);
    return next;
  }

  async function edit<T>(change: StageEdit, call: () => Promise<ActionResult<T>>): Promise<boolean> {
    const id = pending.add(change);
    const result = await inLine(call);
    if (result.ok) {
      pending.saved(id);
      return true;
    }
    pending.failed(id);
    toast({ title: result.error });
    return false;
  }

  return {
    stages: pending.value,
    rename: (key, label) => edit({ kind: "rename", key, label }, () => renameStage(projectId, key, label)),
    skip: (key, skipped) => edit({ kind: "skip", key, skipped }, () => skipStage(projectId, key, skipped)),
    move: (key, toPosition) => edit({ kind: "move", key, toPosition }, () => moveStage(projectId, key, toPosition)),
    add: async (label, after) => {
      const result = await inLine(() => addStage(projectId, label, after));
      if (result.ok) return result.value.key;
      toast({ title: result.error });
      return null;
    },
    remove: async (key) => {
      const result = await inLine(() => removeStage(projectId, key));
      if (result.ok) return result.value;
      toast({ title: result.error });
      return null;
    },
  };
}


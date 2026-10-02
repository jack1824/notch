"use client";

import { useCallback, useMemo, useState } from "react";
import { saveResearchResource } from "@/app/studio/research/actions";
import { useToast } from "@/components/ui/Toast";
import type { Resource, ResourceId } from "@/lib/research/types";
import { SAVE_FAILED } from "@/lib/saving";

// One-tap saves from a research run (the research judge report §1.4): the server re-reads the
// resource from the student's own run and saves it to the Swatchbook, and to the stage the
// drawer was opened from. Each card shows "Saving", then "In your Swatchbook"; "Save all in
// this theme" saves up to 12, one after another (the store's preview limiter paces them). The
// states belong to one run: ids R1..R24 repeat from run to run, so a new run starts clean.
// "Save somewhere else" (the record sheet) passes its own destination.

export type SaveState = "saving" | "saved" | "failed";

/** Where a save goes when it is not the drawer's own place: the Swatchbook only, or another project. */
export interface SaveTarget {
  projectId: string | null;
  stage: string | null;
  /** "Saved to <label>". */
  label: string;
}

export interface ResourceSaves {
  states: Partial<Record<ResourceId, SaveState>>;
  save(resource: Resource, target?: SaveTarget): Promise<boolean>;
  saveAll(resources: readonly Resource[]): Promise<void>;
}

type RunStates = { runId: string | null; states: Partial<Record<ResourceId, SaveState>> };

export const MAX_SAVE_ALL = 12;

export function useResourceSaves(runId: string | null, projectId: string | null, stage: string | null, stageLabel: string | null): ResourceSaves {
  const { toast } = useToast();
  const [byRun, setByRun] = useState<RunStates>({ runId: null, states: {} });
  const states = useMemo(() => (byRun.runId === runId ? byRun.states : {}), [byRun, runId]);

  const saveOne = useCallback(
    async (resource: Resource, target?: SaveTarget): Promise<{ ok: boolean; notice: string | null; already: boolean; error: string | null }> => {
      if (!runId) return { ok: false, notice: null, already: false, error: SAVE_FAILED };
      const mark = (value: SaveState) =>
        setByRun((current) => ({ runId, states: { ...(current.runId === runId ? current.states : {}), [resource.id]: value } }));
      mark("saving");
      let result: Awaited<ReturnType<typeof saveResearchResource>>;
      try {
        result = await saveResearchResource({ runId, resourceId: resource.id, projectId: target ? target.projectId : projectId, stage: target ? target.stage : stage });
      } catch {
        result = { ok: false, error: SAVE_FAILED };
      }
      mark(result.ok ? "saved" : "failed");
      return result.ok
        ? { ok: true, notice: result.value.notice, already: result.value.alreadySaved, error: null }
        : { ok: false, notice: null, already: false, error: result.error };
    },
    [runId, projectId, stage],
  );

  const save = useCallback(
    async (resource: Resource, target?: SaveTarget) => {
      const result = await saveOne(resource, target);
      if (!result.ok) {
        toast({ title: result.error ?? SAVE_FAILED });
        return false;
      }
      const label = target ? target.label : stageLabel;
      const swatchbookOnly = target ? target.projectId === null : !stageLabel;
      toast({
        title: result.already
          ? swatchbookOnly
            ? "Already in your Swatchbook"
            : `Already saved, now in ${label} too`
          : swatchbookOnly
            ? "Saved to your Swatchbook"
            : `Saved to ${label}`,
        description: result.notice ?? undefined,
      });
      return true;
    },
    [saveOne, toast, stageLabel],
  );

  const saveAll = useCallback(
    async (resources: readonly Resource[]) => {
      let saved = 0;
      for (const resource of resources.slice(0, MAX_SAVE_ALL)) {
        if (states[resource.id] === "saved") continue;
        const result = await saveOne(resource);
        if (result.ok) saved += 1;
      }
      const what = `${saved} ${saved === 1 ? "resource" : "resources"}`;
      toast({ title: saved === 0 ? "Nothing new to save" : stageLabel ? `Saved ${what} to ${stageLabel}` : `Saved ${what} to your Swatchbook` });
    },
    [saveOne, states, toast, stageLabel],
  );

  return { states, save, saveAll };
}

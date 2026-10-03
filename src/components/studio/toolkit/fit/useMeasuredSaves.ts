"use client";

import { useEffect, useState } from "react";
import { saveFitMeasuredAction } from "@/app/studio/workbench/[projectId]/fit/actions";
import { createAutosave, type Autosave, type SaveState } from "@/components/studio/tech-pack/autosave";
import type { FittingView } from "@/lib/data/fit";
import { typedCm } from "@/lib/fit/compare";
import type { FitMeasured } from "@/lib/fit/types";
import { SAVE_FAILED, settle } from "@/lib/saving";

// What was measured at each fitting, saved as the student types (the tech pack builder's
// autosave, one per fitting): a point saves once typing pauses, a cleared field clears it, and
// text that is not a measurement yet waits (the table says so) while the last measurement
// stays saved. "Saving", "Saved" or "Not saved" for the table as a whole: not saved when any
// fitting's save failed (a toast says why, and the next change tries again).

const SAVE_DELAY = 600;

interface FittingSave {
  autosave: Autosave<FitMeasured>;
  /** The measurements as last sent: the saved ones, with every change since. */
  measured: FitMeasured;
}

export interface MeasuredSaves {
  /** A point's text changed: save the fitting's measurements once typing pauses. */
  measure: (fitting: Pick<FittingView, "id" | "measured">, code: string, text: string) => void;
  state: SaveState;
}

export function useMeasuredSaves(onError: (error: string) => void): MeasuredSaves {
  const [states, setStates] = useState<Record<string, SaveState>>({});
  // One autosave per fitting, made the first time it is measured here; kept across renders.
  const [saves] = useState(() => new Map<string, FittingSave>());

  // A save still waiting goes now when the page is hidden or the Fit Log closes.
  useEffect(() => {
    const flush = () => saves.forEach((save) => save.autosave.flush());
    function onVisibilityChange() {
      if (document.visibilityState === "hidden") flush();
    }
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      flush();
    };
  }, [saves]);

  function saveOf(fitting: Pick<FittingView, "id" | "measured">): FittingSave {
    const known = saves.get(fitting.id);
    if (known) return known;
    const save: FittingSave = {
      measured: { ...fitting.measured },
      autosave: createAutosave<FitMeasured>({
        delay: SAVE_DELAY,
        save: async (measured) => {
          const result = await settle(saveFitMeasuredAction(fitting.id, measured));
          return result.ok ? { ok: true } : result;
        },
        onState: (state) => setStates((current) => (current[fitting.id] === state ? current : { ...current, [fitting.id]: state })),
        onError,
        fallbackError: SAVE_FAILED,
      }),
    };
    saves.set(fitting.id, save);
    return save;
  }

  function measure(fitting: Pick<FittingView, "id" | "measured">, code: string, text: string) {
    const value = typedCm(text);
    // Not a measurement yet: nothing to save, and the last one stays.
    if (value === null) return;
    const save = saveOf(fitting);
    const next = { ...save.measured };
    if (value === undefined) delete next[code];
    else next[code] = value;
    save.measured = next;
    save.autosave.changed(next);
  }

  const all = Object.values(states);
  const state: SaveState = all.includes("failed")
    ? "failed"
    : all.includes("saving")
      ? "saving"
      : all.includes("saved")
        ? "saved"
        : "idle";
  return { measure, state };
}

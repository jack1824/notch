"use client";

import { useState } from "react";
import type { RangeCriticOutput } from "@/lib/ai/capabilities/range-critic";
import { AREA_LABELS } from "@/lib/range/types";
import { cx } from "@/lib/cx";
import { LoggedNote, RevealResult } from "./ResultParts";
import { noteLabel, useStageNotes } from "./useStageNotes";

// The Range Critic's observations (RangePlanner.dc.html:62-73; docs/BRANCH_AI_PLAN.md §7.2):
// "Read your 6 looks and 11 sketches. These are observations to think about, not changes.",
// then each observation with its area, what it noticed and its question, "Add to stage notes"
// (as the Assistant's, in the stage the critic was asked from) and "Dismiss", and the AI log
// line. Used in the Range Planner's panel and in the Assistant drawer. Nothing in the plan
// changes: the critic describes, the student decides.

export interface RangeCriticResultProps {
  output: RangeCriticOutput;
  actionId: string | null;
  cached: boolean;
  projectId: string;
  /** The stage to add notes to; null adds to the stage the critic was asked from. */
  stage: string | null;
  /** The plan's looks, for the opening line; left out it says "your range plan". */
  lookCount?: number;
  className?: string;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** "Range Critic (Assistant), silhouette: Five of six looks end at the ankle. Is that rhythm intentional?" */
function noteText(observation: RangeCriticOutput["observations"][number]): string {
  const looks = observation.looks.length > 0 ? ` (${observation.looks.length === 1 ? "look" : "looks"} ${observation.looks.join(", ")})` : "";
  return `Range Critic (Assistant), ${AREA_LABELS[observation.area].toLowerCase()}${looks}: ${observation.finding} ${observation.suggestion}`;
}

export function RangeCriticResult({ output, actionId, cached, projectId, stage, lookCount, className }: RangeCriticResultProps) {
  const notes = useStageNotes({ projectId, actionId, stage });
  const [dismissed, setDismissed] = useState<Set<number>>(() => new Set());
  const read =
    lookCount !== undefined
      ? `Read your ${plural(lookCount, "look", "looks")}${output.sketches_read > 0 ? ` and ${plural(output.sketches_read, "sketch", "sketches")}` : ""}.`
      : `Read your range plan${output.sketches_read > 0 ? ` and ${plural(output.sketches_read, "sketch", "sketches")}` : ""}.`;
  const shown = output.observations.map((observation, index) => ({ observation, index })).filter(({ index }) => !dismissed.has(index));

  return (
    <RevealResult id={actionId ?? "range-critic"} className={cx("flex flex-col", className)}>
      <p data-result-part className="pb-1 text-13 leading-normal text-ink-2">
        {read} These are observations to think about, not changes.
      </p>
      <ul className="flex flex-col">
        {shown.map(({ observation, index }) => {
          const text = noteText(observation);
          const state = notes.stateOf(`o${index}`, text);
          return (
            <li key={index} data-result-part className="flex flex-col gap-1.5 border-t border-line py-3">
              <span className="text-12 font-semibold text-indigo">
                {AREA_LABELS[observation.area]}
                {observation.looks.length > 0 ? (
                  <span className="font-normal text-ink-2">
                    {", "}
                    {observation.looks.length === 1 ? "look" : "looks"} {observation.looks.join(", ")}
                  </span>
                ) : null}
              </span>
              <p className="text-14 leading-normal">
                {observation.finding} <span className="text-ink-2">{observation.suggestion}</span>
              </p>
              <span className="flex flex-wrap gap-x-3">
                {notes.canAdd ? (
                  <button
                    type="button"
                    onClick={state === "idle" ? () => void notes.add(`o${index}`, text) : undefined}
                    aria-disabled={state !== "idle" || undefined}
                    aria-label={`${noteLabel(state)}: ${observation.finding}`}
                    className={cx(
                      "h-9 text-13 font-semibold transition-colors touch-target",
                      state === "idle" ? "cursor-pointer text-indigo hover:underline" : "cursor-default text-ink-2",
                    )}
                  >
                    {noteLabel(state)}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setDismissed((current) => new Set(current).add(index))}
                  aria-label={`Dismiss: ${observation.finding}`}
                  className="h-9 cursor-pointer text-13 text-ink-2 transition-colors hover:text-ink hover:underline touch-target"
                >
                  Dismiss
                </button>
              </span>
            </li>
          );
        })}
      </ul>
      {shown.length === 0 ? (
        <p className="border-t border-line py-3 text-13 text-ink-2">All dismissed. Ask again after you change the plan.</p>
      ) : null}
      <LoggedNote cached={cached} />
    </RevealResult>
  );
}

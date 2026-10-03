"use client";

import { Info, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { addCriticNoteAction } from "@/app/studio/workbench/[projectId]/range/actions";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { RangeFlag } from "@/lib/range/checks";
import { criticScopeLine } from "@/lib/range/critic";
import type { RangeSummary } from "@/lib/range/summary";
import { AREA_LABELS } from "@/lib/range/types";
import { settle } from "@/lib/saving";
import type { SaveState } from "@/components/studio/tech-pack/autosave";
import { AskRangeCritic } from "./AskRangeCritic";
import { useDismissed } from "./useDismissed";

// The Range Critic panel (RangePlanner.dc.html:62-73). What it holds today is the engine's
// rule-based reading of the plan (rangeChecks in src/lib/range/checks.ts): warnings, which the
// strip shows too, and notes, which only show here. Each says what it found and what the
// student could do. "Add to stage notes" puts it, as worded here, at the end of the notes of the
// stage the Range Planner belongs to (addCriticNoteAction), and says, here and in its toast with
// a link to the stage, that stage notes are the chapter's text once the project is published,
// so the student edits the note into her own words (or removes it) first; "Dismiss" hides it in
// this browser until the finding changes. These are counted, not written by AI, so they carry no Assistant
// mark and are not logged in the AI log.
//
// The header's toggle says "Show Range Critic" rather than the mockup's "Ask the Range
// Critic": showing the counted notes asks nothing of anyone. The asking is the Assistant's
// section at the end (AskRangeCritic, the range_critic capability, docs/BRANCH_AI_PLAN.md
// §7.2), marked with the notch mark, an "Ask the Range Critic" AI action and its logged
// observations.

export interface RangeCriticProps {
  id: string;
  projectId: string;
  /** The stage a note is added to; null hides "Add to stage notes". */
  notesStage: { label: string } | null;
  summary: RangeSummary;
  flags: RangeFlag[];
  /** The plan's autosave state: the Assistant reads the plan as saved. */
  saveState: SaveState;
  /** Sends a change still waiting to save. */
  onFlush: () => void;
  className?: string;
}

const plain = (text: string) => text.toLowerCase().replace(/[\d.]/g, "").replace(/\s+/g, " ").trim();

/**
 * The detail without a first sentence that only repeats the message ("5 of 6 looks end at the
 * ankle. If that rhythm..."; "All 6 looks end at the ankle." under "All looks end at the ankle").
 */
function detailOf(flag: RangeFlag): string {
  const [first, ...rest] = flag.detail.split(/(?<=\.)\s+/);
  return plain(first) === plain(flag.message) ? rest.join(" ") : flag.detail;
}

/** The note as it goes into the stage's notes: "Range Critic, silhouette: 5 of 6 looks end at the ankle. ..." */
function noteText(flag: RangeFlag): string {
  const detail = detailOf(flag);
  return `Range Critic, ${AREA_LABELS[flag.area].toLowerCase()}: ${flag.message}.${detail ? ` ${detail}` : ""}`;
}

export function RangeCritic({ id, projectId, notesStage, summary, flags, saveState, onFlush, className }: RangeCriticProps) {
  const { ids, dismiss, restoreAll } = useDismissed(projectId);
  const { toast } = useToast();
  // Notes added (or on their way) this visit, by flag id and the text added.
  const [added, setAdded] = useState<Record<string, "adding" | string>>({});
  const shown = flags.filter((flag) => !ids.includes(flag.id));
  const hidden = flags.length - shown.length;

  async function addToNotes(flag: RangeFlag) {
    const text = noteText(flag);
    if (added[flag.id] === "adding" || added[flag.id] === text) return;
    setAdded((current) => ({ ...current, [flag.id]: "adding" }));
    const result = await settle(addCriticNoteAction(projectId, text));
    if (!result.ok) {
      setAdded((current) => {
        const next = { ...current };
        delete next[flag.id];
        return next;
      });
      toast({ title: result.error });
      return;
    }
    setAdded((current) => ({ ...current, [flag.id]: text }));
    toast({
      title: `Added to the ${result.value.stageLabel} notes`,
      description: "Stage notes show on your portfolio page once the project is published. Edit them there first.",
      action: {
        label: "Edit the notes",
        href: `/studio/workbench/${encodeURIComponent(projectId)}?stage=${encodeURIComponent(result.value.stageKey)}`,
      },
    });
  }

  return (
    <aside id={id} aria-labelledby={`${id}-title`} className={cx("flex flex-col gap-3 bg-card p-5", className)}>
      <div className="flex items-baseline gap-2">
        <h2 id={`${id}-title`} className="text-16 font-semibold">
          Range Critic
        </h2>
        <span className="ml-auto text-13 text-ink-2">Counted from your plan</span>
      </div>
      <p className="text-13 leading-normal text-ink-2">
        {summary.pieces === 0
          ? "Fill a few looks and the checks start: lengths and colors that repeat, missing layers, empty looks."
          : `${criticScopeLine(summary)} These are observations to think about, not changes.`}
      </p>

      {summary.pieces > 0 && flags.length === 0 ? (
        <p className="border-t border-line py-3 text-14 leading-normal">
          Nothing stands out: the lengths, colors and layers are balanced across the looks.
        </p>
      ) : null}

      {shown.length > 0 ? (
        <ul className="flex flex-col">
          {shown.map((flag) => {
            const Icon = flag.level === "warning" ? TriangleAlert : Info;
            const detail = detailOf(flag);
            return (
              <li key={flag.id} className="flex flex-col gap-1.5 border-t border-line py-3">
                <span className="flex items-center gap-1.5 text-12 font-semibold text-indigo">
                  <Icon
                    size={14}
                    strokeWidth={1.75}
                    aria-hidden
                    className={cx("shrink-0", flag.level === "warning" ? "text-warning" : "text-info")}
                  />
                  <span className="sr-only">{flag.level === "warning" ? "Warning, " : "Note, "}</span>
                  {AREA_LABELS[flag.area]}
                </span>
                <p className="text-14 leading-normal">
                  <span className="font-semibold">{flag.message}.</span>
                  {detail ? <span className="text-ink-2">{` ${detail}`}</span> : null}
                </p>
                <span className="flex flex-wrap gap-x-3">
                  {notesStage ? (
                    <NoteButton
                      state={added[flag.id] === "adding" ? "adding" : added[flag.id] === noteText(flag) ? "added" : "idle"}
                      message={flag.message}
                      onAdd={() => void addToNotes(flag)}
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={() => dismiss(flag.id)}
                    aria-label={`Dismiss: ${flag.message}`}
                    className="h-9 cursor-pointer text-13 text-ink-2 transition-colors hover:text-ink hover:underline touch-target"
                  >
                    Dismiss
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}

      {notesStage && shown.length > 0 ? (
        <p className="border-t border-line pt-3 text-13 leading-normal text-ink-2">
          {`A note you add goes into the ${notesStage.label} notes, which show on your portfolio page once the project is published. Edit it there into your own words first.`}
        </p>
      ) : null}

      {hidden > 0 ? (
        <p className="flex flex-wrap items-center gap-x-2 border-t border-line pt-3 text-13 text-ink-2">
          {hidden === 1 ? "1 note dismissed." : `${hidden} notes dismissed.`}
          <button
            type="button"
            onClick={restoreAll}
            className="cursor-pointer font-semibold text-indigo hover:underline touch-target"
          >
            Show them again
          </button>
        </p>
      ) : null}

      <div className="mt-auto pt-2">
        <AskRangeCritic projectId={projectId} lookCount={summary.looks} saveState={saveState} onFlush={onFlush} />
      </div>
    </aside>
  );
}

function NoteButton({ state, message, onAdd }: { state: "idle" | "adding" | "added"; message: string; onAdd: () => void }) {
  return (
    <button
      type="button"
      onClick={state === "idle" ? onAdd : undefined}
      aria-disabled={state !== "idle" || undefined}
      aria-label={state === "added" ? `Added to stage notes: ${message}` : `Add to stage notes: ${message}`}
      className={cx(
        "h-9 text-13 font-semibold transition-colors touch-target",
        state === "idle" ? "cursor-pointer text-indigo hover:underline" : "cursor-default text-ink-2",
      )}
    >
      {state === "adding" ? "Adding" : state === "added" ? "Added to stage notes" : "Add to stage notes"}
    </button>
  );
}

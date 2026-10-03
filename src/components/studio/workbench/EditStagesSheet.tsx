"use client";

import { ChevronDown, ChevronUp, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import { cx } from "@/lib/cx";
import type { WorkbenchStageView } from "@/lib/data/studio";
import { STATUS_LABEL, type StageKey } from "./stage-state";
import type { StageEdits } from "./useStageEdits";

// "Edit stages" (docs/plans/round3/n1.md §4e): every stage of the project in order, each with
// its name in a field (saved on Enter or when the field is left; Escape puts the old name
// back and keeps the sheet open), "Move up" and "Move down", "Skip" or "Bring back", and
// "Remove" for a stage the student added. The brief and the final stage are always on: they
// can be renamed, but stay first and last. A stage with content asks before it goes, in its
// own row; its pictures move to the references. "Add a stage" puts a new one just before the
// final stage. Each change saves as it is made (useStageEdits) and is announced politely.
// Opened from the project options, a stage's options, Settings (?edit=stages) and the command
// menu.

export const MAX_STAGES = 16;

export interface EditStagesSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectTitle: string;
  stages: WorkbenchStageView[];
  /** Statuses as shown on the track (live ticks and done stages included). */
  statuses: Record<StageKey, WorkbenchStageView["status"]>;
  edits: StageEdits;
  /** Selects a stage just added, so the Workbench shows it. */
  onAdded: (key: StageKey) => void;
}

export function EditStagesSheet({ open, onOpenChange, projectTitle, stages, statuses, edits, onAdded }: EditStagesSheetProps) {
  const [announcement, setAnnouncement] = useState("");
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<StageKey | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  // After a move, focus goes back to the moved row's button (or its other one at an end).
  const focusAfter = useRef<{ key: StageKey; move: "up" | "down" } | null>(null);
  const addHintId = useId();
  const full = stages.length >= MAX_STAGES;
  const brief = stages.find((stage) => stage.key === "brief");
  const final = stages.find((stage) => stage.key === "final");

  useEffect(() => {
    const target = focusAfter.current;
    if (!target) return;
    focusAfter.current = null;
    const row = listRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(target.key)}"]`);
    const wanted = row?.querySelector<HTMLButtonElement>(`[data-move="${target.move}"]`);
    const other = row?.querySelector<HTMLButtonElement>(`[data-move="${target.move === "up" ? "down" : "up"}"]`);
    (wanted?.getAttribute("aria-disabled") === "true" ? other : wanted)?.focus();
  });

  function move(stage: WorkbenchStageView, direction: "up" | "down") {
    const can = direction === "up" ? stage.canMoveEarlier : stage.canMoveLater;
    if (!can) return;
    const to = stage.position + (direction === "up" ? -1 : 1);
    focusAfter.current = { key: stage.key, move: direction };
    setAnnouncement(`${stage.label} moved to stage ${to} of ${stages.length}.`);
    void edits.move(stage.key, to);
  }

  function skip(stage: WorkbenchStageView, skipped: boolean) {
    setAnnouncement(skipped ? `${stage.label} skipped.` : `${stage.label} is back.`);
    void edits.skip(stage.key, skipped);
  }

  function remove(stage: WorkbenchStageView) {
    setConfirming(null);
    void edits.remove(stage.key).then((result) => {
      if (result) setAnnouncement(`${result.label} removed.`);
    });
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (adding || full) return;
    const label = newName.replace(/\s+/g, " ").trim();
    if (!label) {
      setAddError("Give the stage a name.");
      return;
    }
    setAddError(null);
    setAdding(true);
    void edits.add(label, null).then((key) => {
      setAdding(false);
      if (!key) return;
      setNewName("");
      // Before the final stage: one place ahead of it.
      setAnnouncement(`${label} added as stage ${stages.length} of ${stages.length + 1}.`);
      onAdded(key);
    });
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) setConfirming(null);
        onOpenChange(next);
      }}
      size="md"
      title="Edit stages"
      description={`${projectTitle}. Each change saves as you make it.`}
      onEscapeKeyDown={(event) => {
        // An unsaved name goes back instead (the field's own Escape), and the sheet stays.
        const active = document.activeElement;
        if (active instanceof HTMLInputElement && active.dataset.saved !== undefined && active.value !== active.dataset.saved) {
          event.preventDefault();
        } else if (confirming) {
          event.preventDefault();
          setConfirming(null);
        }
      }}
    >
      <ol ref={listRef} className="flex flex-col">
        {stages.map((stage) => (
          <StageRow
            key={stage.key}
            stage={stage}
            status={statuses[stage.key] ?? stage.status}
            count={stages.length}
            confirming={confirming === stage.key}
            onRename={(label) => {
              void edits.rename(stage.key, label).then((ok) => {
                if (ok) setAnnouncement(`Renamed to ${label}.`);
              });
            }}
            onMove={(direction) => move(stage, direction)}
            onSkip={(skipped) => skip(stage, skipped)}
            onRemove={() => (hasContent(stage) ? setConfirming(stage.key) : remove(stage))}
            onConfirmRemove={() => remove(stage)}
            onKeep={() => setConfirming(null)}
          />
        ))}
      </ol>

      <form noValidate onSubmit={add} className="flex flex-col gap-1.5 border-t border-line pt-4">
        <div className="flex items-end gap-2">
          <Field label="Add a stage" className="flex-1">
            <TextInput
              border="line"
              autoComplete="off"
              maxLength={60}
              placeholder="Exhibition design"
              disabled={full}
              value={newName}
              onChange={(event) => {
                setNewName(event.target.value);
                if (addError) setAddError(null);
              }}
              aria-invalid={addError ? true : undefined}
              aria-describedby={addHintId}
            />
          </Field>
          <Button type="submit" variant="outline" size="md" aria-disabled={adding || full || undefined}>
            {adding ? "Adding" : "Add stage"}
          </Button>
        </div>
        <p id={addHintId} className="text-13 text-ink-2" role={addError ? "alert" : undefined}>
          {addError ?? (full ? `A project has ${MAX_STAGES} stages at most.` : `It goes before ${final?.label ?? "the final stage"}.`)}
        </p>
      </form>

      <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center">
        <p className="flex-1 text-13 text-ink-2">
          Skipped stages are left out of your progress and your portfolio page. {brief?.label ?? "The brief"} and{" "}
          {final?.label ?? "the final stage"} always stay, because your portfolio page is built on them.
        </p>
        <SheetClose asChild>
          <Button variant="primary" size="md">
            Done
          </Button>
        </SheetClose>
      </div>

      <p role="status" className="sr-only">
        {announcement}
      </p>
    </Sheet>
  );
}

/** Whether removing the stage loses anything: pictures, text, a title or ticks. */
function hasContent(stage: WorkbenchStageView): boolean {
  return (
    stage.pictures.length > 0 ||
    stage.links.length > 0 ||
    Boolean(stage.body?.trim()) ||
    Boolean(stage.title?.trim()) ||
    stage.checklist.some((item) => item.done)
  );
}

interface StageRowProps {
  stage: WorkbenchStageView;
  status: WorkbenchStageView["status"];
  count: number;
  confirming: boolean;
  onRename: (label: string) => void;
  onMove: (direction: "up" | "down") => void;
  onSkip: (skipped: boolean) => void;
  onRemove: () => void;
  onConfirmRemove: () => void;
  onKeep: () => void;
}

function StageRow({ stage, status, confirming, onRename, onMove, onSkip, onRemove, onConfirmRemove, onKeep }: StageRowProps) {
  const [value, setValue] = useState(stage.label);
  const [error, setError] = useState<string | null>(null);
  const [seen, setSeen] = useState(stage.label);
  const statusId = useId();
  const confirmId = useId();
  const keepRef = useRef<HTMLButtonElement>(null);
  const skipped = status === "skipped";

  // A saved name (here or elsewhere) replaces the field's text while it is not being edited.
  if (stage.label !== seen) {
    setSeen(stage.label);
    setValue(stage.label);
  }

  useEffect(() => {
    if (confirming) keepRef.current?.focus();
  }, [confirming]);

  function commit() {
    const next = value.replace(/\s+/g, " ").trim();
    if (!next) {
      setError(null);
      setValue(stage.label);
      return;
    }
    setError(null);
    if (next !== stage.label) onRename(next);
  }

  const pictures = stage.pictures.length + stage.links.length;

  return (
    <li data-row={stage.key} className="flex flex-col gap-2 border-t border-line py-3 first:border-t-0 first:pt-0">
      <div className="flex flex-col gap-2 md:flex-row md:items-start md:gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="w-6 shrink-0 pt-3.5 font-mono text-11 text-chalk">{stage.number}</span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <TextInput
              border="line"
              aria-label={`Name of stage ${stage.position}`}
              aria-describedby={statusId}
              aria-invalid={error ? true : undefined}
              maxLength={60}
              data-saved={stage.label}
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setError(event.target.value.trim() ? null : "Give the stage a name.");
              }}
              onBlur={commit}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commit();
                } else if (event.key === "Escape") {
                  setError(null);
                  setValue(stage.label);
                }
              }}
              className={cx(skipped && "text-chalk")}
            />
            <span id={statusId} className="text-12 text-ink-2">
              {error ?? `${STATUS_LABEL[status]}${stage.isCustom ? ", added by you" : ""}`}
            </span>
          </div>
        </div>

        {confirming ? null : (
          <div className="flex shrink-0 items-center justify-end gap-1 md:pt-0.5">
            <Button
              variant="quiet"
              size="sm"
              icon={ChevronUp}
              data-move="up"
              aria-label={`Move ${stage.label} up`}
              aria-disabled={!stage.canMoveEarlier || undefined}
              onClick={() => onMove("up")}
            />
            <Button
              variant="quiet"
              size="sm"
              icon={ChevronDown}
              data-move="down"
              aria-label={`Move ${stage.label} down`}
              aria-disabled={!stage.canMoveLater || undefined}
              onClick={() => onMove("down")}
            />
            {stage.alwaysOn ? (
              <span className="w-[92px] text-center text-12 text-chalk">Always on</span>
            ) : (
              <Button
                variant="quiet"
                size="sm"
                aria-label={skipped ? `Bring back ${stage.label}` : `Skip ${stage.label}`}
                onClick={() => onSkip(!skipped)}
                className="w-[92px]"
              >
                {skipped ? "Bring back" : "Skip"}
              </Button>
            )}
            {stage.canDelete ? (
              <Button variant="quiet" size="sm" icon={Trash2} aria-label={`Remove ${stage.label}`} onClick={onRemove} />
            ) : (
              <span aria-hidden="true" className="hidden size-10 md:block" />
            )}
          </div>
        )}
      </div>

      {confirming ? (
        <div
          role="group"
          aria-labelledby={confirmId}
          className="ml-9 flex flex-col gap-2.5 border border-line bg-card p-3"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              onKeep();
            }
          }}
        >
          <p id={confirmId} className="text-14 text-ink">
            Remove {stage.label}?{" "}
            {pictures > 0 ? `Its ${pictures === 1 ? "picture moves" : `${pictures} pictures move`} to the project's references. ` : ""}
            Its notes and list go.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={onConfirmRemove}>
              Remove stage
            </Button>
            <Button ref={keepRef} variant="quiet" size="sm" onClick={onKeep}>
              Keep it
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

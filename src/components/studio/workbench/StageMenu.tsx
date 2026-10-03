"use client";

import { ArrowLeft, ArrowRight, EyeOff, Eye, ListOrdered, MoreHorizontal, PenLine, Plus, Trash2 } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import type { WorkbenchStageView } from "@/lib/data/studio";
import { useInitialFocus } from "./useInitialFocus";
import { WorkbenchMenu } from "./WorkbenchMenu";

// A stage's options, the "..." beside its status in the stage panel (docs/plans/round3/m6.md,
// B2.2): rename it (the heading becomes a field), move it earlier or later, skip it or bring it
// back (never the brief or the final stage), add a stage after it, delete it (a stage the
// student added), or open "Edit stages" for all of them. Adding and deleting ask in a small
// sheet first; each change is saved by WorkbenchProject (useStageEdits), and a refusal comes
// back as a toast.

export interface StageMenuProps {
  stage: WorkbenchStageView;
  skipped: boolean;
  /** The stage after which a new one goes ("before" for the final stage). */
  isFinal: boolean;
  /** Stages in the project, for the limit. */
  count: number;
  onRename: () => void;
  onMove: (direction: "earlier" | "later") => void;
  onSkip: (skipped: boolean) => void;
  /** Resolves true once the stage is added (and selected). */
  onAdd: (label: string) => Promise<boolean>;
  /** Resolves true once the stage is deleted. */
  onDelete: () => Promise<boolean>;
  onEditAll: () => void;
}

export function StageMenu({ stage, skipped, isFinal, count, onRename, onMove, onSkip, onAdd, onDelete, onEditAll }: StageMenuProps) {
  const [sheet, setSheet] = useState<"add" | "delete" | null>(null);
  const pictures = stage.pictures.length + stage.links.length;

  return (
    <>
      <WorkbenchMenu
        trigger={<Button variant="quiet" size="sm" icon={MoreHorizontal} aria-label={`Options for ${stage.label}`} />}
        items={[
          { label: "Rename stage", icon: PenLine, onSelect: onRename },
          stage.canMoveEarlier && { label: "Move earlier", icon: ArrowLeft, onSelect: () => onMove("earlier") },
          stage.canMoveLater && { label: "Move later", icon: ArrowRight, onSelect: () => onMove("later") },
          stage.canSkip &&
            (skipped
              ? { label: "Bring this stage back", icon: Eye, onSelect: () => onSkip(false) }
              : { label: "Skip this stage", icon: EyeOff, onSelect: () => onSkip(true) }),
          { label: "Add a stage", icon: Plus, onSelect: () => setSheet("add"), separated: true },
          stage.canDelete && { label: "Delete this stage", icon: Trash2, onSelect: () => setSheet("delete") },
          { label: "Edit all stages", icon: ListOrdered, onSelect: onEditAll, separated: true },
        ]}
      />

      <Sheet
        open={sheet === "add"}
        onOpenChange={(open) => setSheet(open ? "add" : null)}
        title="Add a stage"
        description={
          isFinal
            ? `It goes before ${stage.label}. Its text and pictures become a chapter of your portfolio page.`
            : `It goes after ${stage.label}. Its text and pictures become a chapter of your portfolio page.`
        }
      >
        {sheet === "add" ? <AddStageForm full={count >= 16} onAdd={onAdd} onDone={() => setSheet(null)} /> : null}
      </Sheet>

      <Sheet
        open={sheet === "delete"}
        onOpenChange={(open) => setSheet(open ? "delete" : null)}
        title={`Delete ${stage.label}?`}
      >
        {sheet === "delete" ? (
          <DeleteStageBody
            pictures={pictures}
            onDelete={onDelete}
            onDone={() => setSheet(null)}
          />
        ) : null}
      </Sheet>
    </>
  );
}

function AddStageForm({ full, onAdd, onDone }: { full: boolean; onAdd: (label: string) => Promise<boolean>; onDone: () => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(full ? "A project has 16 stages at most." : null);
  const [adding, setAdding] = useState(false);
  const errorId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  useInitialFocus(nameRef);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (adding || full) return;
    const label = name.replace(/\s+/g, " ").trim();
    if (!label) return setError("Give the stage a name.");
    setError(null);
    setAdding(true);
    void onAdd(label).then((ok) => {
      setAdding(false);
      if (ok) onDone();
    });
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <Field label="Stage name">
        <TextInput
          ref={nameRef}
          autoComplete="off"
          maxLength={60}
          disabled={full}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (error && !full) setError(null);
          }}
          aria-invalid={error && !full ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
      </Field>
      {error ? (
        <p id={errorId} role="alert" className="text-13 text-ink">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="primary" size="lg" aria-disabled={adding || full || undefined} className="w-full">
        {adding ? "Adding stage" : "Add stage"}
      </Button>
    </form>
  );
}

function DeleteStageBody({ pictures, onDelete, onDone }: { pictures: number; onDelete: () => Promise<boolean>; onDone: () => void }) {
  const [deleting, setDeleting] = useState(false);
  const keepRef = useRef<HTMLButtonElement>(null);

  // The safe answer has focus first.
  useInitialFocus(keepRef);

  return (
    <div className="flex flex-col gap-5">
      <p className="text-14 leading-[1.5] text-ink-2">
        Its text and checklist are deleted.{" "}
        {pictures > 0
          ? `Its ${pictures === 1 ? "picture moves" : `${pictures} pictures move`} to the project's references. `
          : ""}
        This cannot be undone.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          variant="dark"
          size="md"
          aria-disabled={deleting || undefined}
          onClick={() => {
            if (deleting) return;
            setDeleting(true);
            void onDelete().then((ok) => {
              setDeleting(false);
              if (ok) onDone();
            });
          }}
        >
          {deleting ? "Deleting stage" : "Delete stage"}
        </Button>
        <Button ref={keepRef} variant="quiet" size="md" onClick={onDone}>
          Keep stage
        </Button>
      </div>
    </div>
  );
}

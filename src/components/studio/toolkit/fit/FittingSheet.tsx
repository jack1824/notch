"use client";

import { CircleAlert, ImagePlus } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { deleteFittingAction, logFittingAction, updateFittingAction } from "@/app/studio/workbench/[projectId]/fit/actions";
import { PicturePicker } from "@/components/studio/toolkit/range/PicturePicker";
import { Button } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import { cx } from "@/lib/cx";
import type { FittingView } from "@/lib/data/fit";
import type { ToolPicture } from "@/lib/data/range";
import { fitName, MAX_FIT_TEXT } from "@/lib/fit/log";
import { PHOTO_VIEWS, type PhotoView } from "@/lib/fit/types";
import { settle } from "@/lib/saving";
import type { UUID } from "@/lib/types";

// Logs a fitting, or changes one (docs/BRANCH_AI_PLAN.md §5.6: "date, photos (front, side,
// back), issues, changes made, next steps"). Photos are kept in that order (fitPhotos in
// src/lib/fit/log.ts reads them by place), so the side photo follows the front and the back
// follows the side; only the last one can be taken out. Issues and changes are one per line,
// as the notes pane numbers them. The engine's checks (validateFitting) answer in the form when
// a save is refused; nothing is lost from the fields. Deleting asks once, in place.

export type FittingSheetMode = { kind: "new"; lookNo: number; fitNo: number } | { kind: "edit"; lookNo: number; fitting: FittingView };

export interface FittingSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: FittingSheetMode;
  projectId: UUID;
  pictures: ToolPicture[];
  /** Opens with this view's photo picker showing. */
  startAt?: PhotoView;
  onSaved: (saved: { fitNo: number; isNew: boolean }) => void;
  onDeleted: (fitNo: number) => void;
}

const VIEW_LABELS: Record<PhotoView, string> = { front: "Front", side: "Side", back: "Back" };

/** Today as the Studio's calendar date (students are in India). */
function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

interface Slot {
  id: UUID;
  src: string | null;
  color: string;
}

export function FittingSheet({ open, onOpenChange, mode, projectId, pictures, startAt, onSaved, onDeleted }: FittingSheetProps) {
  const editing = mode.kind === "edit" ? mode.fitting : null;
  const fitNo = editing ? editing.fitNo : mode.kind === "new" ? mode.fitNo : 1;
  const [date, setDate] = useState(editing?.fittedOn ?? today());
  const [slots, setSlots] = useState<(Slot | null)[]>(() =>
    PHOTO_VIEWS.map((view) => {
      const photo = editing?.photos[view];
      return photo ? { id: photo.id, src: photo.src, color: photo.color } : null;
    }),
  );
  const [issues, setIssues] = useState(editing?.form.issues ?? "");
  const [changes, setChanges] = useState(editing?.form.changes ?? "");
  const [nextSteps, setNextSteps] = useState(editing?.form.next_steps ?? "");
  const [active, setActive] = useState<PhotoView | null>(startAt ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const errorId = useId();
  const issuesHint = useId();
  const changesHint = useId();

  const filled = slots.findIndex((slot) => slot === null);
  const count = filled === -1 ? slots.length : filled;
  const activeIndex = active ? PHOTO_VIEWS.indexOf(active) : -1;

  function choose(id: UUID | null, preview?: string) {
    if (activeIndex < 0) return;
    if (id === null) {
      // Only the last photo comes out, so the others keep their views.
      setSlots((current) => current.map((slot, index) => (index >= activeIndex ? null : slot)));
      return;
    }
    const picture = pictures.find((candidate) => candidate.id === id);
    const slot: Slot = { id, src: preview ?? picture?.src ?? null, color: picture?.color ?? "#E6E8E1" };
    setSlots((current) => current.map((existing, index) => (index === activeIndex ? slot : existing)));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    const fields = {
      fitted_on: date,
      photo_item_ids: slots.slice(0, count).map((slot) => (slot as Slot).id),
      issues,
      changes,
      next_steps: nextSteps,
    };
    const result = editing
      ? await settle(updateFittingAction(editing.id, fields))
      : await settle(logFittingAction(projectId, { ...fields, look_no: mode.lookNo }));
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const savedNo = result.value && "fitNo" in result.value ? result.value.fitNo : fitNo;
    onSaved({ fitNo: savedNo, isNew: !editing });
    onOpenChange(false);
  }

  async function remove() {
    if (!editing || saving) return;
    setSaving(true);
    setError(null);
    const result = await settle(deleteFittingAction(editing.id));
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      setConfirmDelete(false);
      return;
    }
    onDeleted(editing.fitNo);
    onOpenChange(false);
  }

  const name = fitName(fitNo).toLowerCase();

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={editing ? `${fitName(fitNo)}, look ${mode.lookNo}` : `Log fitting ${fitNo}, look ${mode.lookNo}`}
      description={editing ? "Change the date, photos or notes, then save." : "The date, photos and what you found. Only the date is needed."}
    >
      <form onSubmit={submit} aria-describedby={error ? errorId : undefined} className="flex flex-col gap-5">
        <Field label="Date of the fitting" labelStyle="strong" className="sm:max-w-[240px]">
          <TextInput type="date" required value={date} onChange={(event) => setDate(event.target.value)} />
        </Field>

        <div role="group" aria-label="Photos" className="flex flex-col gap-3">
          <span className="text-14 font-semibold">Photos</span>
          <div className="grid grid-cols-3 gap-3">
            {PHOTO_VIEWS.map((view, index) => {
              const slot = slots[index];
              const allowed = index <= count;
              const isActive = active === view;
              return (
                <button
                  key={view}
                  type="button"
                  disabled={!allowed}
                  aria-pressed={isActive}
                  aria-label={slot ? `${VIEW_LABELS[view]} photo, chosen. Change it` : allowed ? `Add the ${view} photo` : `${VIEW_LABELS[view]} photo, after the ${PHOTO_VIEWS[index - 1]} photo`}
                  onClick={() => setActive(isActive ? null : view)}
                  className={cx(
                    "relative flex aspect-[4/5] cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden border text-13 transition-colors",
                    slot ? "border-line bg-paper-2" : "border-dashed border-line text-ink-2 hover:border-chalk",
                    isActive && "ring-2 ring-ink ring-offset-2 ring-offset-paper",
                    !allowed && "cursor-not-allowed text-chalk hover:border-line",
                  )}
                  style={slot && !slot.src ? { backgroundColor: slot.color } : undefined}
                >
                  {slot?.src ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={slot.src} alt="" className="absolute inset-0 size-full object-cover" />
                  ) : !slot ? (
                    <ImagePlus size={18} strokeWidth={1.75} aria-hidden />
                  ) : null}
                  {slot ? (
                    <span data-surface="dark" className="absolute inset-x-0 bottom-0 bg-night/80 px-2 py-1 text-12 text-ink">
                      {VIEW_LABELS[view]}
                    </span>
                  ) : (
                    <span>{VIEW_LABELS[view]}</span>
                  )}
                </button>
              );
            })}
          </div>
          {/* Kept mounted while the sheet is open, so a photo just uploaded keeps its preview. */}
          <div hidden={activeIndex < 0} className="flex flex-col gap-2 border-t border-line pt-3">
            <PicturePicker
              label={active ? `${VIEW_LABELS[active]} photo` : "Photo"}
              pictures={pictures}
              value={activeIndex >= 0 ? (slots[activeIndex]?.id ?? null) : null}
              onChange={choose}
              projectId={projectId}
              stage="fit"
              uploadLabel={active ? `Upload the ${active} photo` : "Upload a photo"}
              allowNone={activeIndex >= 0 && activeIndex === count - 1}
            />
          </div>
        </div>

        <Field
          label="Issues"
          labelStyle="strong"
          hint="One issue per line. They are numbered in the notes."
          hintId={issuesHint}
        >
          <TextArea
            rows={4}
            value={issues}
            maxLength={MAX_FIT_TEXT}
            aria-describedby={issuesHint}
            placeholder="Shoulder too wide, drops 3 cm past the shoulder point"
            onChange={(event) => setIssues(event.target.value)}
          />
        </Field>
        <Field label="Changes made" labelStyle="strong" hint="One change per line." hintId={changesHint}>
          <TextArea
            rows={3}
            value={changes}
            maxLength={MAX_FIT_TEXT}
            aria-describedby={changesHint}
            placeholder="Shoulder reduced by 2 cm each side"
            onChange={(event) => setChanges(event.target.value)}
          />
        </Field>
        <Field label="Next steps" labelStyle="strong">
          <TextArea
            rows={2}
            value={nextSteps}
            maxLength={MAX_FIT_TEXT}
            placeholder="Cut the next toile in the final fabric"
            onChange={(event) => setNextSteps(event.target.value)}
          />
        </Field>

        {error ? (
          <p id={errorId} role="alert" className="flex items-start gap-2 text-14 font-semibold text-ink">
            <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:items-center">
          {editing ? (
            confirmDelete ? (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Button variant="dark" size="md" onClick={remove} aria-disabled={saving}>
                  {`Delete ${name} for good`}
                </Button>
                <Button variant="outline" size="md" onClick={() => setConfirmDelete(false)}>
                  Keep it
                </Button>
              </div>
            ) : (
              <Button variant="outline" size="md" onClick={() => setConfirmDelete(true)}>
                {`Delete ${name}`}
              </Button>
            )
          ) : (
            <SheetClose asChild>
              <Button variant="outline" size="md">
                Cancel
              </Button>
            </SheetClose>
          )}
          <Button type="submit" variant="primary" size="md" aria-disabled={saving} className="sm:ml-auto">
            {saving ? "Saving" : editing ? "Save changes" : `Save ${name}`}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

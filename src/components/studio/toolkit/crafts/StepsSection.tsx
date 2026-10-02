"use client";

import { ArrowDown, ArrowUp, ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import { PLACEHOLDER, stepNumber, WRITING_NOTE, type CraftStep } from "@/lib/crafts";
import { ADD_BUTTON_ID, fieldId, photoCount } from "./model";
import type { PictureOption } from "./PhotoSheet";
import { PictureTile } from "./PictureTile";
import { QuietInput, QuietTextarea } from "./QuietField";

// "Process" (CraftDoc.dc.html:46-53): the ordered steps, each with its mono number in indigo,
// an 88 x 66 photo and the title and notes the student writes in place, then the note on
// writing in the artisans' words (its border indigo, not the mockup's tape yellow: tape is for
// progress and measurement only). Empty notes show the engine's placeholder; nothing is ever
// filled in for the student. Each step can move up or down, take photos, or be removed.

export interface StepsSectionProps {
  steps: readonly CraftStep[];
  /** A stable key per step, so a moved step keeps its fields (and focus can follow it). */
  keys: readonly string[];
  pictures: ReadonlyMap<string, PictureOption>;
  limits: { line: number; text: number };
  onChange: (index: number, patch: Partial<CraftStep>) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  onPhotos: (index: number) => void;
  onAdd: () => void;
}

const ICON_BUTTON =
  "touch-target grid size-8 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink aria-disabled:cursor-not-allowed aria-disabled:text-chalk aria-disabled:hover:bg-transparent";

export function StepsSection({
  steps,
  keys,
  pictures,
  limits,
  onChange,
  onMove,
  onRemove,
  onPhotos,
  onAdd,
}: StepsSectionProps) {
  return (
    <div className="flex flex-col">
      {steps.length > 0 ? (
        <ol className="flex flex-col">
          {steps.map((step, index) => {
            const n = stepNumber(index);
            const first = step.photo_item_ids.map((id) => pictures.get(id)).find(Boolean);
            const count = step.photo_item_ids.length;
            return (
              <li
                key={keys[index] ?? index}
                data-step={keys[index]}
                className="grid grid-cols-[24px_auto_minmax(0,1fr)] gap-x-3.5 gap-y-1 border-t border-line py-3 last:border-b sm:grid-cols-[24px_auto_minmax(0,1fr)_auto]"
              >
                <span aria-hidden="true" className="pt-1 font-mono text-12 text-indigo">
                  {n}
                </span>
                <div className="flex shrink-0 flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => onPhotos(index)}
                    aria-label={count > 0 ? `Photos for step ${n}, ${photoCount(count)}` : `Add photos to step ${n}`}
                    className={cx(
                      "grid h-12 w-16 cursor-pointer place-items-center transition-opacity hover:opacity-90 sm:h-[66px] sm:w-[88px]",
                      first ? null : "border border-dashed border-chalk/60 text-ink-2 hover:border-ink",
                    )}
                  >
                    {first ? (
                      <PictureTile src={first.src} color={first.color} alt={null} className="size-full" />
                    ) : (
                      <ImagePlus size={18} strokeWidth={1.75} aria-hidden />
                    )}
                  </button>
                  {count > 1 ? <span className="font-mono text-11 text-chalk">{photoCount(count)}</span> : null}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <QuietInput
                    id={fieldId(`steps.${index}.title`)}
                    aria-label={`Step ${n} title`}
                    placeholder="[Step title]"
                    maxLength={limits.line}
                    value={step.title}
                    onChange={(event) => onChange(index, { title: event.target.value })}
                    className="text-15 font-semibold"
                  />
                  <QuietTextarea
                    id={fieldId(`steps.${index}.notes`)}
                    aria-label={`Step ${n} notes`}
                    placeholder={PLACEHOLDER.stepNotes}
                    maxLength={limits.text}
                    value={step.notes}
                    onChange={(event) => onChange(index, { notes: event.target.value })}
                    className="text-14 text-ink-2 focus:text-ink"
                  />
                </div>
                <div
                  role="group"
                  aria-label={`Step ${n}`}
                  className="col-start-3 -ml-1.5 flex items-start gap-1 sm:col-start-4 sm:row-start-1 sm:ml-0 sm:pt-0.5"
                >
                  <button
                    type="button"
                    data-action="up"
                    aria-label={`Move step ${n} up`}
                    aria-disabled={index === 0 || undefined}
                    onClick={() => (index === 0 ? undefined : onMove(index, index - 1))}
                    className={ICON_BUTTON}
                  >
                    <ArrowUp size={16} strokeWidth={1.75} aria-hidden />
                  </button>
                  <button
                    type="button"
                    data-action="down"
                    aria-label={`Move step ${n} down`}
                    aria-disabled={index === steps.length - 1 || undefined}
                    onClick={() => (index === steps.length - 1 ? undefined : onMove(index, index + 1))}
                    className={ICON_BUTTON}
                  >
                    <ArrowDown size={16} strokeWidth={1.75} aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove step ${n}`}
                    onClick={() => onRemove(index)}
                    className={ICON_BUTTON}
                  >
                    <Trash2 size={16} strokeWidth={1.75} aria-hidden />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="flex flex-col items-start gap-3 border-y border-line py-6">
          <p className="text-15 text-ink-2">
            No steps yet. Add the first step of the process, as the artisans showed it.
          </p>
          <Button id={ADD_BUTTON_ID.steps} variant="outline" size="md" onClick={onAdd}>
            Add a step
          </Button>
        </div>
      )}
      <p className="mt-3.5 border-l-[3px] border-indigo bg-card px-3.5 py-3 text-13 leading-normal text-ink-2">
        {WRITING_NOTE}
      </p>
    </div>
  );
}

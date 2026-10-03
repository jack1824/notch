"use client";

import { Minus, Plus } from "lucide-react";
import { useId } from "react";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";

// A small count with a minus and a plus: the loom's shafts and treadles (docs/SCREENS.md, "shaft
// and treadle steppers"), the float limit and the zoom. The value is mono (a count, a size).
// The two buttons are 40px squares with a 44px hit area on touch screens; at a limit the
// button says so (aria-disabled) and changes nothing; with a limit note it also says why
// ("The studio works with up to 8 shafts for now."), in its description and in a toast when
// pressed. The value is announced as it changes.

export interface StepperProps {
  /** The visible label, "Shafts". */
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** "Fewer shafts" / "More shafts". */
  decreaseLabel: string;
  increaseLabel: string;
  /** How the value reads: 4, "13 px". Default the number. */
  format?: (value: number) => string;
  /** The sentence a press at the lowest or highest value shows. */
  minNote?: string;
  maxNote?: string;
  /** The next value down and up. Default one less and one more. */
  step?: (value: number, direction: 1 | -1) => number;
  className?: string;
}

const BUTTON =
  "touch-target grid size-10 shrink-0 cursor-pointer place-items-center text-ink transition-colors hover:bg-paper-2 aria-disabled:cursor-not-allowed aria-disabled:text-chalk aria-disabled:hover:bg-transparent";

export function Stepper({
  label,
  value,
  min,
  max,
  onChange,
  decreaseLabel,
  increaseLabel,
  format = String,
  minNote,
  maxNote,
  step = (current, direction) => current + direction,
  className,
}: StepperProps) {
  const { toast } = useToast();
  const id = useId();
  const atMin = value <= min;
  const atMax = value >= max;
  const minNoteShown = atMin && minNote ? minNote : null;
  const maxNoteShown = atMax && maxNote ? maxNote : null;

  function press(direction: 1 | -1) {
    const note = direction === 1 ? maxNoteShown : minNoteShown;
    if (note) toast({ title: note });
    if (direction === 1 ? atMax : atMin) return;
    onChange(direction === 1 ? Math.min(max, step(value, 1)) : Math.max(min, step(value, -1)));
  }

  return (
    <div role="group" aria-label={label} className={cx("flex items-center gap-2", className)}>
      <span aria-hidden="true" className="text-13 text-ink-2">
        {label}
      </span>
      <span className="flex items-center border border-line bg-card">
        <button
          type="button"
          aria-label={decreaseLabel}
          aria-disabled={atMin || undefined}
          aria-describedby={minNoteShown ? `${id}-min` : undefined}
          onClick={() => press(-1)}
          className={BUTTON}
        >
          <Minus size={16} strokeWidth={1.75} aria-hidden />
        </button>
        <output aria-live="polite" className="min-w-9 px-1 text-center font-mono text-14 text-ink">
          {format(value)}
        </output>
        <button
          type="button"
          aria-label={increaseLabel}
          aria-disabled={atMax || undefined}
          aria-describedby={maxNoteShown ? `${id}-max` : undefined}
          onClick={() => press(1)}
          className={BUTTON}
        >
          <Plus size={16} strokeWidth={1.75} aria-hidden />
        </button>
      </span>
      {minNoteShown ? (
        <span id={`${id}-min`} hidden>
          {minNoteShown}
        </span>
      ) : null}
      {maxNoteShown ? (
        <span id={`${id}-max`} hidden>
          {maxNoteShown}
        </span>
      ) : null}
    </div>
  );
}

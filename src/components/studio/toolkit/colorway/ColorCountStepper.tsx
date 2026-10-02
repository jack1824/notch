"use client";

import { Minus, Plus } from "lucide-react";
import { useId } from "react";
import { cx } from "@/lib/cx";

// "Quantize to N colors (default 6, 2 to 16)" (docs/SCREENS.md §16): how many colors the
// print is read as. The count is mono (a number); the steps stop at what the print has, so a
// four-color block print never offers a fifth. A changed count reads the print again and
// starts the colorways afresh, which the hint says.

export interface ColorCountStepperProps {
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  onChange: (value: number) => void;
  className?: string;
}

const STEP =
  "touch-target grid size-10 cursor-pointer place-items-center rounded-full border border-ink text-ink transition-colors hover:bg-paper-2 aria-disabled:cursor-not-allowed aria-disabled:border-line aria-disabled:text-chalk aria-disabled:hover:bg-transparent";

export function ColorCountStepper({ value, min, max, disabled = false, onChange, className }: ColorCountStepperProps) {
  const labelId = useId();
  const hintId = useId();
  const lower = disabled || value <= min;
  const higher = disabled || value >= max;
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <span id={labelId} className="text-13 text-ink-2">
        Colors in the print
      </span>
      <div role="group" aria-labelledby={labelId} aria-describedby={hintId} className="flex h-11 items-center gap-3">
        <button
          type="button"
          aria-label="Fewer colors"
          aria-disabled={lower || undefined}
          onClick={lower ? undefined : () => onChange(value - 1)}
          className={STEP}
        >
          <Minus size={16} strokeWidth={1.75} aria-hidden />
        </button>
        <output aria-live="polite" className="min-w-6 text-center font-mono text-15 text-ink">
          {value}
        </output>
        <button
          type="button"
          aria-label="More colors"
          aria-disabled={higher || undefined}
          onClick={higher ? undefined : () => onChange(value + 1)}
          className={STEP}
        >
          <Plus size={16} strokeWidth={1.75} aria-hidden />
        </button>
      </div>
      <span id={hintId} className="sr-only">
        {max <= min ? "This print has one color." : `From ${min} to ${max}. Changing it starts the colorways again.`}
      </span>
    </div>
  );
}

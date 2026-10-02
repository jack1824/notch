"use client";

import { useId, useState } from "react";
import { TextInput } from "@/components/ui/Field";
import { cx } from "@/lib/cx";

// A number the student types (a tile width in cm, a drop in %, a length in m): the text is
// theirs while they type, and each value that reads as a number goes to the tool at once, so
// the preview follows the typing. Leaving the field puts back the value in use. The unit sits
// after the box in mono, as measurements do.

export interface NumberFieldProps {
  label: string;
  value: number;
  onValue: (value: number) => void;
  unit: string;
  min?: number;
  max?: number;
  step?: number;
  /** A line under the field, for its aria-describedby. */
  hint?: string;
  disabled?: boolean;
  className?: string;
}

function display(value: number): string {
  return Number.isFinite(value) ? String(Math.round(value * 100) / 100) : "";
}

export function NumberField({ label, value, onValue, unit, min, max, step = 0.1, hint, disabled, className }: NumberFieldProps) {
  const [text, setText] = useState<string | null>(null);
  const hintId = useId();
  return (
    <div className={cx("flex min-w-0 flex-col gap-1.5", className)}>
      <label className="flex flex-col gap-1.5">
        <span className="text-13 text-ink-2">{label}</span>
        <span className="flex items-center gap-2">
          <TextInput
            type="number"
            inputMode="decimal"
            value={text ?? display(value)}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            aria-describedby={hint ? hintId : undefined}
            onChange={(event) => {
              setText(event.target.value);
              const next = Number(event.target.value.replace(",", "."));
              if (event.target.value.trim() !== "" && Number.isFinite(next)) onValue(next);
            }}
            onBlur={() => setText(null)}
            className="font-mono"
          />
          <span className="shrink-0 font-mono text-13 text-ink-2">{unit}</span>
        </span>
      </label>
      {hint ? (
        <span id={hintId} className="text-12 text-ink-2">
          {hint}
        </span>
      ) : null}
    </div>
  );
}

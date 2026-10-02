"use client";

import { useState, type Ref } from "react";
import { CellInput, type CellInputProps } from "./CellInput";
import { formatCm, parseDecimal, sanitizeDecimal } from "./model";

// A measurement or tolerance cell: a decimal in cm, typed with the decimal keypad on phones.
// While the cell is focused it keeps what the student types ("23." on the way to "23.5")
// and passes every complete number up; empty stays empty, never 0. Leaving the cell shows
// the saved value again. A required cell (tolerance) keeps its last number when cleared,
// and a number past `max` is not passed up (the store would refuse it).

export interface DecimalCellProps
  extends Omit<CellInputProps, "value" | "onValueChange" | "align" | "inputMode"> {
  value: number | undefined;
  onValueChange: (value: number | undefined) => void;
  /** The cell cannot be left empty; clearing it keeps the last number. */
  required?: boolean;
  /** The largest number the cell passes up. */
  max?: number;
  ref?: Ref<HTMLInputElement>;
}

export function DecimalCell({
  value,
  onValueChange,
  required = false,
  max = Infinity,
  onFocus,
  onBlur,
  ...props
}: DecimalCellProps) {
  // null while the cell is not being edited: it then shows the value it holds.
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <CellInput
      {...props}
      align="right"
      inputMode="decimal"
      value={draft ?? formatCm(value)}
      onFocus={(event) => {
        setDraft(formatCm(value));
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setDraft(null);
        onBlur?.(event);
      }}
      onValueChange={(text) => {
        const clean = sanitizeDecimal(text);
        setDraft(clean);
        const parsed = parseDecimal(clean);
        if (parsed === null || (parsed === undefined && required) || (parsed !== undefined && parsed > max)) return;
        if (parsed !== value) onValueChange(parsed);
      }}
    />
  );
}

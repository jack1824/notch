"use client";

import { useState, type ComponentProps, type KeyboardEvent } from "react";
import { cx } from "@/lib/cx";

// A whole-number field for the draft's figures (ends, picks, EPI and PPI, a color's thread
// count), mono as data is, in the mockup's box (WeaveStudio.dc.html:21, 88-89: 1px border,
// card fill, 40px; 44px on touch screens). The caller sets its width and border color.
// It keeps what the student types until they leave the field or press Enter, then hands the
// number on; the engine clamps it to the v1 limits and the field shows the result. Escape,
// or a field left empty, goes back to the value.

export interface NumberInputProps extends Omit<ComponentProps<"input">, "value" | "onChange" | "type" | "min" | "max"> {
  value: number;
  min: number;
  max: number;
  onCommit: (value: number) => void;
}

export function NumberInput({ value, min, max, onCommit, className, onBlur, onKeyDown, ...props }: NumberInputProps) {
  const [text, setText] = useState(String(value));
  const [shown, setShown] = useState(value);
  // A new value from outside (an undo, the engine's clamp) replaces what was typed.
  if (shown !== value) {
    setShown(value);
    setText(String(value));
  }

  function commit() {
    const number = Number.parseInt(text, 10);
    if (Number.isNaN(number)) {
      setText(String(value));
      return;
    }
    const next = Math.min(max, Math.max(min, number));
    setText(String(next));
    if (next !== value) onCommit(next);
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event);
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
    } else if (event.key === "Escape") {
      setText(String(value));
    }
  }

  return (
    <input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={text}
      onChange={(event) => setText(event.target.value.replace(/[^\d]/g, "").slice(0, 6))}
      onBlur={(event) => {
        commit();
        onBlur?.(event);
      }}
      onKeyDown={keyDown}
      className={cx("h-10 min-w-0 border bg-card px-2.5 font-mono text-14 text-ink pointer-coarse:h-11", className)}
    />
  );
}

import type { ComponentProps, Ref } from "react";
import { cx } from "@/lib/cx";

// A table cell's value as an input that reads as plain text until it is focused
// (TechPack.dc.html:63-90): transparent, the table's type, filling the cell, with the focus
// ring drawn inside the cell. A hidden copy of the text sizes the cell, so the table's
// columns take their widths from what is written in them, as the mockup's plain cells do,
// and grow while the student types. Inputs are one line, so the text never wraps.

export interface CellInputProps extends Omit<ComponentProps<"input">, "value" | "onChange" | "size"> {
  value: string;
  onValueChange: (value: string) => void;
  /** Right for numbers and quantities, left for names. Default left. */
  align?: "left" | "right";
  /** The cell's inner padding. Default the mockup's 8px 10px. */
  padding?: string;
  /** Classes for the wrapper that sizes the cell. */
  className?: string;
  ref?: Ref<HTMLInputElement>;
}

const DEFAULT_PADDING = "px-2.5 py-2";

export function CellInput({
  value,
  onValueChange,
  align = "left",
  padding = DEFAULT_PADDING,
  placeholder,
  className,
  ref,
  ...props
}: CellInputProps) {
  return (
    <span className={cx("relative block", className)}>
      {/* Sizes the cell like the text it holds; a space keeps an empty cell one line tall. */}
      <span aria-hidden="true" className={cx("invisible block whitespace-pre", padding)}>
        {value || placeholder || " "}
      </span>
      <input
        ref={ref}
        type="text"
        autoComplete="off"
        spellCheck={false}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onValueChange(event.target.value)}
        className={cx(
          "absolute inset-0 size-full min-w-0 bg-transparent text-ink transition-colors",
          "hover:bg-ink/5 focus-visible:-outline-offset-2",
          align === "right" ? "text-right" : "text-left",
          padding,
        )}
        {...props}
      />
    </span>
  );
}

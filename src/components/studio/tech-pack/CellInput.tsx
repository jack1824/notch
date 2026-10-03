import type { ComponentProps, Ref } from "react";
import { cx } from "@/lib/cx";

// A table cell's value as an input that reads as plain text until it is focused
// (TechPack.dc.html:63-90): transparent, the table's type, filling the cell, with the focus
// ring drawn inside the cell. A hidden copy of the text sizes the cell, so the table's
// columns take their widths from what is written in them, as the mockup's plain cells do,
// and grow while the student types. Inputs are one line, so the text never wraps.
//
// Where the table fixes its column widths instead (the bill of materials on phones), the
// copy is clipped to the cell, so a long value neither widens the table nor runs into the
// next cell: the input scrolls its text while focused and ends it with an ellipsis when not.
// On touch screens every cell is at least 44px tall, so rows keep their remove buttons'
// 44px tap areas apart, and at least 44px wide, so a one-digit size column is still a 44px
// target (the measurement chart then scrolls sideways on a phone).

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
    <span className={cx("relative block overflow-hidden pointer-coarse:min-h-11 pointer-coarse:min-w-11", className)}>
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
          "absolute inset-0 size-full min-w-0 bg-transparent text-ellipsis text-ink transition-colors",
          "hover:bg-ink/5 focus-visible:-outline-offset-2",
          align === "right" ? "text-right" : "text-left",
          padding,
        )}
        {...props}
      />
    </span>
  );
}

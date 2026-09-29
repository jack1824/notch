import { X } from "lucide-react";
import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

// The small remove control of an editable table row or column. In a row it sits at the
// right end of the first cell and shows while the row is hovered or has focus, and always
// on touch screens, where there is no hover. The row carries the `group` class.

export interface RowRemoveButtonProps extends Omit<ComponentProps<"button">, "children" | "aria-label"> {
  /** What it removes, as the button's name: "Remove point of measure A". */
  label: string;
  /** "row": hidden until the row is hovered or focused. "always": always shown. Default "row". */
  reveal?: "row" | "always";
  /** 24px instead of 28px, for a column header. */
  compact?: boolean;
}

export function RowRemoveButton({ label, reveal = "row", compact = false, className, ...props }: RowRemoveButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cx(
        compact ? "size-6" : "size-7",
        "grid shrink-0 cursor-pointer place-items-center rounded-full bg-card text-ink-2 touch-target",
        "transition-colors hover:bg-paper-2 hover:text-ink",
        reveal === "row" &&
          "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100",
        className,
      )}
      {...props}
    >
      <X size={compact ? 14 : 16} strokeWidth={1.75} aria-hidden />
    </button>
  );
}

"use client";

import { useRef, type ComponentProps, type KeyboardEvent } from "react";
import { ToggleGroup } from "radix-ui";
import { cx } from "@/lib/cx";

// A set of separate 44px pills where one is chosen: the motion ad's camera move, length and
// format (MotionAd.dc.html:63-66, :77-85, :108-109). Larger than a Chip (30px) and not joined
// like a SegmentedControl: off pills are card with a line border, the chosen one is ink with
// on-ink text at 600.
//
// Same behavior as SegmentedControl, on Radix ToggleGroup (type "single"): one tab stop, the
// arrow keys move and select, and the choice never becomes empty.

const MOVE_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"]);

export interface OptionGroupOption<V extends string = string> {
  value: V;
  label: string;
  disabled?: boolean;
}

export interface OptionGroupProps<V extends string = string>
  extends Omit<ComponentProps<"div">, "defaultValue" | "dir" | "onChange"> {
  options: readonly OptionGroupOption<V>[];
  value: V;
  onValueChange: (value: V) => void;
  /** Names the choice for screen readers ("Camera move"). */
  "aria-label": string;
  /** "grid" lays the pills out two to a row (camera moves); "row" side by side (length, format). Default "row". */
  layout?: "row" | "grid";
}

export function OptionGroup<V extends string>({
  options,
  value,
  onValueChange,
  layout = "row",
  className,
  onKeyDown,
  ...rest
}: OptionGroupProps<V>) {
  // See SegmentedControl: selection follows focus when it moved by an arrow key.
  const movedByKey = useRef(false);

  function select(next: string) {
    const option = options.find((candidate) => candidate.value === next);
    if (option && option.value !== value) onValueChange(option.value);
  }

  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      onValueChange={select}
      loop
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        if (MOVE_KEYS.has(event.key)) {
          movedByKey.current = true;
          setTimeout(() => {
            movedByKey.current = false;
          });
        }
        onKeyDown?.(event);
      }}
      className={cx(layout === "grid" ? "grid grid-cols-2 gap-2" : "flex flex-wrap gap-2", className)}
      {...rest}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          disabled={option.disabled}
          onFocus={() => {
            if (!movedByKey.current) return;
            movedByKey.current = false;
            select(option.value);
          }}
          className={cx(
            "inline-flex h-11 cursor-pointer items-center justify-center rounded-full border px-3.5 text-14 whitespace-nowrap transition-colors",
            "data-[state=off]:border-line data-[state=off]:bg-card data-[state=off]:text-ink data-[state=off]:enabled:hover:border-chalk",
            "data-[state=on]:border-ink data-[state=on]:bg-ink data-[state=on]:font-semibold data-[state=on]:text-on-ink",
            "disabled:cursor-not-allowed data-[state=off]:disabled:text-chalk",
            // Forced colors drops fills, so the chosen pill uses the system highlight pair.
            "forced-colors:data-[state=on]:bg-[Highlight]! forced-colors:data-[state=on]:text-[HighlightText] forced-colors:data-[state=on]:forced-color-adjust-none",
          )}
        >
          {/* The hidden bold copy reserves the 600 width so the pill does not grow when chosen. */}
          <span className="grid justify-items-center">
            <span className="col-start-1 row-start-1">{option.label}</span>
            <span aria-hidden="true" className="invisible col-start-1 row-start-1 font-semibold">
              {option.label}
            </span>
          </span>
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

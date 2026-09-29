"use client";

import { useRef, type ComponentProps, type KeyboardEvent } from "react";
import { ToggleGroup } from "radix-ui";
import { cx } from "@/lib/cx";

// A pill of mutually exclusive segments: Grid / Cutting table (Swatchbook.dc.html:28-31),
// 7 days / 30 days / Season (FrontRow.dc.html:26-30), From one photo / Reel from lookbook
// (MotionAd.dc.html:27-30). 1px ink border, 40px segments, 14px; the active segment is ink
// with on-ink text at 600.
//
// Built on Radix ToggleGroup (type "single"): a radiogroup whose segments are radios with
// aria-checked, one tab stop, and arrow keys, Home and End to move between segments.

/** Keys Radix roving focus uses to move between segments. */
const MOVE_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
  "PageUp",
  "PageDown",
]);

const PADDING = {
  // 16px sides: Swatchbook.dc.html:29-30, MotionAd.dc.html:28-29
  md: "px-4",
  // 14px sides, for three or more segments: FrontRow.dc.html:27-29
  sm: "px-3.5",
} as const;

export interface SegmentedControlOption<V extends string = string> {
  value: V;
  /** Visible text, sentence case ("Cutting table"). */
  label: string;
  /** Shown but not selectable, for example a mode that is not built yet. */
  disabled?: boolean;
}

export interface SegmentedControlProps<V extends string = string>
  extends Omit<ComponentProps<"div">, "defaultValue" | "dir" | "onChange"> {
  options: readonly SegmentedControlOption<V>[];
  /** The selected option. Always one of `options`: the control never becomes empty. */
  value: V;
  onValueChange: (value: V) => void;
  /** Names the choice for screen readers ("View", "Period"). */
  "aria-label": string;
  /** Segment side padding: `md` 16px (default), `sm` 14px. Both are 40px tall. */
  size?: keyof typeof PADDING;
  /** Disables every segment. */
  disabled?: boolean;
}

/**
 * One choice at a time from a short list of views or periods. Controlled: pass `value` and
 * `onValueChange`. Clicking the selected segment keeps it selected (Radix would clear it),
 * and moving with the arrow keys also selects, as a radio group should.
 *
 * A light-surface component. On a dark-theme page (data-theme="dark") all its tokens flip
 * together and it reads. Inside a data-surface="dark" area ink turns light but paper-2 does
 * not, so a hovered segment goes light on light and only the active segment is sure to
 * read: on night, put the control inside a data-surface="light" island with a paper or card
 * fill.
 */
export function SegmentedControl<V extends string>({
  options,
  value,
  onValueChange,
  size = "md",
  disabled,
  className,
  onKeyDown,
  ...rest
}: SegmentedControlProps<V>) {
  // Radix moves focus on arrow keys but leaves the selection where it was. For a radio
  // group the selection follows focus, so a move key raises this flag and the segment that
  // receives focus selects itself (and lowers the flag).
  //
  // Radix moves focus in a timeout that the focused segment's own keydown handler queues.
  // That handler runs before the root's (the event bubbles up to it), so the timeout the
  // root queues below runs after Radix's and lowers the flag whether or not focus moved (a
  // modifier key, or no other segment to move to). Nothing waits for keyup, which may
  // never reach the group, and a flag left raised would select the next segment that
  // gets focus by any other means.
  const movedByKey = useRef(false);

  function select(next: string) {
    const option = options.find((candidate) => candidate.value === next);
    // Radix reports "" when the selected segment is clicked again: ignore it.
    if (option && option.value !== value) onValueChange(option.value);
  }

  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      onValueChange={select}
      disabled={disabled}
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
      className={cx("inline-flex shrink-0 rounded-full border border-ink", className)}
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
            // touch-target grows the 40px segment to a 44px hit area. The group is not
            // overflow-hidden (that would clip the hit area and the focus ring), so the end
            // segments round themselves to match the pill.
            "touch-target inline-flex h-10 cursor-pointer items-center justify-center whitespace-nowrap text-14 text-ink transition-colors first:rounded-l-full last:rounded-r-full focus-visible:z-10",
            "data-[state=on]:bg-ink data-[state=on]:font-semibold data-[state=on]:text-on-ink",
            "data-[state=off]:enabled:hover:bg-paper-2",
            "disabled:cursor-not-allowed data-[state=off]:disabled:text-chalk data-[state=on]:disabled:bg-ink-2",
            PADDING[size],
          )}
        >
          {/* The hidden bold copy reserves the 600 width, so the pill keeps its size when
              the selection moves. */}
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

import type { ComponentProps, MouseEvent } from "react";
import { cx } from "@/lib/cx";

// Chips and tags, from the Swatchbook mockup: `.tag` in docs/mockups/Swatchbook.dc.html:20
// (30px pill, 13px, padding 0 12, paper-2 fill) and the active "Hand-block print" filter at
// :50 (ink fill, light text). Chip is the toggle; Tag is the same look as plain text.

// Shared by both: the visual pill. Chip adds the 44px hit area and the pressed states.
const PILL =
  "inline-flex h-7.5 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-13";

export interface ChipProps extends Omit<ComponentProps<"button">, "aria-pressed"> {
  /** Whether the chip is on. Rendered as aria-pressed, so a Chip is always a toggle. */
  pressed: boolean;
  /**
   * Called with the next pressed state on click. Use this or `onClick`. If `onClick` calls
   * `event.preventDefault()`, the change is skipped.
   */
  onPressedChange?: (pressed: boolean) => void;
}

/**
 * A toggle chip for filters and choices ("Hand-block print", "A-line"). A real
 * `<button aria-pressed>` with a 44px hit area around the 30px pill. Off: paper-2 fill,
 * ink text. On: ink fill, on-ink text (so it also reads inside dark areas).
 *
 * No "use client": it only creates a click handler when `onPressedChange` is passed, which a
 * client component does, so a server component can still render a static chip.
 */
export function Chip({
  pressed,
  onPressedChange,
  onClick,
  type = "button",
  className,
  children,
  ...rest
}: ChipProps) {
  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    onClick?.(event);
    if (!event.defaultPrevented) onPressedChange?.(!pressed);
  }

  return (
    <button
      type={type}
      aria-pressed={pressed}
      onClick={onPressedChange ? handleClick : onClick}
      className={cx(
        PILL,
        "touch-target cursor-pointer transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        pressed
          ? "bg-ink text-on-ink enabled:hover:bg-ink-2"
          : "bg-paper-2 text-ink enabled:hover:bg-line-soft",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export interface TagProps extends ComponentProps<"span"> {
  /**
   * `fill` (default): paper-2 fill, ink text, as in "Tagged automatically" and "Tagged for
   * you". `outline`: 1px line border, ink-2 text, for secondary facts beside filled tags
   * (docs/mockups/Main.dc.html:235-236, "CLO3D", "Available from January").
   */
  variant?: "fill" | "outline";
}

/** A non-interactive tag: the Chip look as a `<span>`, for tag lists on items and captures. */
export function Tag({ variant = "fill", className, children, ...rest }: TagProps) {
  return (
    <span
      className={cx(
        PILL,
        variant === "fill" ? "bg-paper-2 text-ink" : "border border-line text-ink-2",
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}

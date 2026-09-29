import type { ComponentProps, MouseEvent } from "react";
import { cx } from "@/lib/cx";

// Chips and tags, from the Swatchbook mockup: `.tag` in docs/mockups/Swatchbook.dc.html:20
// (30px pill, 13px, padding 0 12, paper-2 fill) and the active "Hand-block print" filter at
// :50 (ink fill, light text). Chip is the toggle; Tag is the same look as plain text. Both
// are light-surface components, like every chip in the mockups (see the doc comments).

// Shared by both: the visual pill. Each adds its own side padding, because Chip spends 1px
// of the mockup's 12px on its border. Chip adds the 44px hit area and the pressed states.
const PILL = "inline-flex h-7.5 shrink-0 items-center whitespace-nowrap rounded-full text-13";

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
 * ink text. On: ink fill, on-ink text.
 *
 * A light-surface component. On a dark-theme page (data-theme="dark") all its tokens flip
 * together and it reads. Inside a data-surface="dark" area ink turns light but paper-2 does
 * not, so only the pressed state reads there: a row of chips on night goes inside a
 * data-surface="light" island with a paper or card fill.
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
        // A 1px transparent border: invisible here, but forced colors (Windows high
        // contrast) paints borders in the system text color, so the pill keeps its edge
        // when fills are removed. Border-box sizing keeps the pill 30px tall with it, and
        // 11px padding plus the border keeps the mockup's 12px sides. The fill runs under
        // the transparent border, so the visible pill is the same 30px as a Tag.
        "touch-target border border-transparent px-2.75 transition-colors",
        "cursor-pointer disabled:cursor-not-allowed",
        // Disabled stays readable instead of fading, as Button and SegmentedControl do. Off:
        // chalk text on the paper-2 fill, 4.71:1 (6.2:1 on a dark-theme page). On: ink-2
        // fill with on-ink text, 7.36:1; in dark scopes ink-2 turns light and on-ink dark,
        // 9.8:1. Hover only applies while enabled.
        pressed
          ? "bg-ink text-on-ink enabled:hover:bg-ink-2 disabled:bg-ink-2"
          : "bg-paper-2 text-ink enabled:hover:bg-line-soft disabled:text-chalk",
        // Forced colors removes fills, which would hide which chips are on. The pressed chip
        // opts out of forced colors and uses the system highlight pair, so it stays marked
        // in any contrast theme. These are system color keywords, not brand colors. The
        // fills are important so the hover and disabled fills above never land under
        // HighlightText. A pressed disabled chip uses GrayText with Canvas text, the system
        // pair for disabled, so it does not look pressable. Off chips keep the forced
        // colors: the system draws their edge and grays their text when disabled.
        "forced-colors:aria-pressed:bg-[Highlight]! forced-colors:aria-pressed:text-[HighlightText] forced-colors:aria-pressed:forced-color-adjust-none",
        "forced-colors:aria-pressed:disabled:bg-[GrayText]! forced-colors:aria-pressed:disabled:text-[Canvas]",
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
   * you". `outline`: 1px line border, ink-2 text, for secondary facts beside filled tags,
   * at the same 30px size. The 32px pills in the homepage brand band's search illustration
   * (Main.dc.html:233-236) are part of that screen and are built with it in M2.
   */
  variant?: "fill" | "outline";
}

/**
 * A non-interactive tag: the Chip look as a `<span>`, for tag lists on items and captures.
 * A light-surface component like Chip: inside a data-surface="dark" area the fill tag's text
 * turns light on a fill that stays light, so tags on night go inside a data-surface="light"
 * island with a paper or card fill.
 */
export function Tag({ variant = "fill", className, children, ...rest }: TagProps) {
  return (
    <span
      className={cx(
        PILL,
        "px-3",
        variant === "fill" ? "bg-paper-2 text-ink" : "border border-line text-ink-2",
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}

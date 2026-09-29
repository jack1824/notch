import type { ButtonHTMLAttributes, Ref } from "react";
import { cx } from "@/lib/cx";

// A color swatch button, named by its color. Two shapes from the mockups:
// - "circle", 26px: the Swatchbook color filter (Swatchbook.dc.html:41-47). Every unselected
//   dot has a 1px line border there, which also gives light colors (Raw khadi, Rice white) a
//   visible edge on paper, in both themes.
// - "square", 28px with a 1px ink border: a project's palette strip (Studio.dc.html:54).
// Selected (both shapes) is a 2px ink border with a 2px paper ring inside (Swatchbook.dc.html:41).
// The visual size stays as drawn; touch-target gives the 44px hit area on touch screens.
//
// The name shows in a small label above the dot, so color never carries meaning alone. It is
// plain CSS inside the button rather than a tooltip, so it also shows on a tap (a tooltip
// closes on click and never opens on touch) and stays put while the page scrolls: on hover
// with a mouse, on keyboard focus, and on a phone while the tapped dot keeps focus. iOS
// Safari does not focus a tapped button, so there the aria-label and the page's own text
// (the filter status line) carry the name. The label is aria-hidden: aria-label already
// names the button.
//
// The color is painted by an inner span with forced-color-adjust none, because the fill is
// the content. The button itself stays adjustable, so in forced-colors mode its focus ring
// uses the system Highlight color.

export type ColorDotShape = "circle" | "square";

export interface ColorDotProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "color" | "children"> {
  /** Color name: the accessible name and the visible label text, e.g. "Madder red". */
  name: string;
  /** The color itself, e.g. "#8E3328". Student data, applied inline. */
  hex: string;
  /** "circle" for filters, "square" for palette chips. Default "circle". */
  shape?: ColorDotShape;
  /**
   * Set when the dot toggles a filter: drawn as selected and exposed as aria-pressed. Leave
   * undefined for a plain action (a palette chip that opens a filtered view).
   */
  selected?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

export function ColorDot({
  name,
  hex,
  shape = "circle",
  selected,
  className,
  ref,
  ...props
}: ColorDotProps) {
  const circle = shape === "circle";

  return (
    <button
      ref={ref}
      type="button"
      aria-label={name}
      aria-pressed={selected}
      {...props}
      className={cx(
        "group touch-target shrink-0 cursor-pointer",
        circle ? "size-[26px] rounded-full" : "size-7",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "absolute inset-0 forced-color-adjust-none",
          circle && "rounded-full",
          selected
            ? "border-2 border-ink inset-ring-2 inset-ring-paper"
            : circle
              ? "border border-line transition-colors group-hover:border-chalk"
              : "border border-ink",
        )}
        style={{ backgroundColor: hex }}
      />
      <span
        aria-hidden="true"
        className={cx(
          "pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 rounded-kbd bg-ink px-2 py-1 text-12 whitespace-nowrap text-on-ink select-none",
          // Hover only fires where the device can hover (Tailwind wraps it in hover: hover).
          "opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 pointer-coarse:group-focus:opacity-100",
        )}
      >
        {name}
      </span>
    </button>
  );
}

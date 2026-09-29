"use client";

import { Tooltip } from "radix-ui";
import type { ButtonHTMLAttributes, Ref } from "react";
import { cx } from "@/lib/cx";

// A color swatch button, named by its color. Two shapes from the mockups:
// - "circle", 26px: the Swatchbook color filter (Swatchbook.dc.html:41-47). Every unselected
//   dot has a 1px line border there, which also gives light colors (Raw khadi, Rice white) a
//   visible edge on paper, in both themes.
// - "square", 28px with a 1px ink border: a project's palette strip (Studio.dc.html:54).
// Selected (both shapes) is a 2px ink border with a 2px paper ring inside (Swatchbook.dc.html:41).
// The name also shows in a tooltip on hover and keyboard focus, so color never carries
// meaning alone. The visual size stays as drawn; touch-target gives the 44px hit area.

export type ColorDotShape = "circle" | "square";

export interface ColorDotProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "color" | "children"> {
  /** Color name: the accessible name and the tooltip text, e.g. "Madder red". */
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
  style,
  ref,
  ...props
}: ColorDotProps) {
  const circle = shape === "circle";

  return (
    <Tooltip.Provider delayDuration={200} skipDelayDuration={300}>
      <Tooltip.Root>
        <Tooltip.Trigger
          ref={ref}
          type="button"
          aria-label={name}
          aria-pressed={selected}
          {...props}
          className={cx(
            // The fill is the content, so it stays in forced-colors mode.
            "touch-target shrink-0 cursor-pointer forced-color-adjust-none",
            circle ? "size-[26px] rounded-full" : "size-7",
            selected
              ? "border-2 border-ink inset-ring-2 inset-ring-paper"
              : circle
                ? "border border-line transition-colors hover:border-chalk"
                : "border border-ink",
            className,
          )}
          style={{ backgroundColor: hex, ...style }}
        />
        <Tooltip.Portal>
          <Tooltip.Content
            side="top"
            sideOffset={8}
            collisionPadding={8}
            className="z-50 rounded-kbd bg-ink px-2 py-1 text-12 text-paper select-none transition-[opacity,translate] starting:translate-y-0.5 starting:opacity-0"
          >
            {name}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}

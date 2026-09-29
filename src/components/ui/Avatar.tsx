import type { ComponentPropsWithoutRef, Ref } from "react";
import { textOn } from "@/lib/color";
import { cx } from "@/lib/cx";
import { initialsOf } from "@/lib/initials";

export interface AvatarProps extends Omit<ComponentPropsWithoutRef<"span">, "children" | "color"> {
  /** The person's name. Gives the initials and, unless decorative, the accessible name. */
  name: string;
  /** Fill: a student color from data, as a 6-digit hex ("#8E3328"). */
  color: string;
  /** Diameter in px: 36 in the Studio sidebar (StudioNav.dc.html:29), 32 in denser lists. Default 36. */
  size?: 32 | 36;
  /**
   * True when the name is visible right next to the avatar (the sidebar's "Aditi Rao"),
   * so screen readers skip it. Otherwise it is an image named by `name`. Default false.
   */
  decorative?: boolean;
  ref?: Ref<HTMLSpanElement>;
}

const SIZE = { 32: "size-8 text-12", 36: "size-9 text-13" } as const;

/**
 * A circle in the student's color with their initials (no avatar images yet). The
 * initials come from textOn(): white, night or black, the first that reaches 4.5:1 on the
 * fill. Mid tones such as Faded denim fail with white and night, so they get black.
 */
export function Avatar({
  name,
  color,
  size = 36,
  decorative = false,
  className,
  style,
  ref,
  ...rest
}: AvatarProps) {
  return (
    <span
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": name })}
      {...rest}
      ref={ref}
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-full leading-none font-semibold select-none",
        SIZE[size],
        className,
      )}
      style={{
        backgroundColor: color,
        color: textOn(color),
        ...style,
      }}
    >
      {initialsOf(name)}
    </span>
  );
}

import type { ComponentProps } from "react";
import type { LucideIcon } from "lucide-react";
import { Slot } from "radix-ui";

import { cx } from "@/lib/cx";

// The one button (docs/DESIGN_SYSTEM.md, Components: Button). Sizes and paddings come from
// the mockups: sm is the 40px toolbar and panel button (Main.dc.html:80, Workbench.dc.html:60,
// TechPack.dc.html:57), md the 44px page action (Workbench.dc.html:30-31, Studio.dc.html:66),
// lg the 48px marketing button (Main.dc.html .btn), xl the 52px mobile save
// (MobileCapture.dc.html:48).

export type ButtonVariant =
  | "primary"
  | "accent"
  | "outline"
  | "quiet"
  | "dark"
  | "onDark"
  | "onDarkOutline";

export type ButtonSize = "sm" | "md" | "lg" | "xl";

// Every variant keeps a 1px border (transparent on filled ones) so a filled and an outlined
// button of the same size have the same box and sit level in a row.
const base =
  "inline-flex items-center justify-center gap-2 rounded-full border font-semibold whitespace-nowrap";

// sm stays 40px to match the mockups; touch-target grows its tap area to 44px.
const sizes: Record<ButtonSize, string> = {
  sm: "h-10 px-3.5 text-13 touch-target",
  md: "h-11 px-4.5 text-14",
  lg: "h-12 px-6 text-15",
  xl: "h-13 px-7 text-16",
};

// Icon-only buttons (an icon and an aria-label, no text) are circles of the same height.
const iconOnlySizes: Record<ButtonSize, string> = {
  sm: "size-10 touch-target",
  md: "size-11",
  lg: "size-12",
  xl: "size-13",
};

const iconSizes: Record<ButtonSize, number> = { sm: 16, md: 16, lg: 18, xl: 18 };

// Hover shifts to a neighboring token. The press is a 1px drop, skipped under reduced
// motion. Colors ease with the default Notch transition (180ms, --ease-notch).
const interactive = "cursor-pointer transition-colors motion-safe:active:translate-y-px";

const variants: Record<ButtonVariant, string> = {
  // White on indigo is 10.1:1; on indigo-hover 13.7:1. on-indigo turns dark in dark mode.
  primary: "border-transparent bg-indigo text-on-indigo hover:bg-indigo-hover",
  // The project color, already passed through accentFor() so on-accent text reaches 4.5:1.
  // Hover mixes in night (accent-hover), which only raises that contrast.
  accent: "border-transparent bg-accent text-on-accent hover:bg-accent-hover",
  outline: "border-ink text-ink hover:bg-paper-2",
  quiet: "border-line bg-card text-ink hover:border-chalk",
  // An ink pill with on-ink text: 15.5:1 on a light page, 7.4:1 on hover (ink-2). In a
  // dark scope ink turns light and on-ink dark, so the same classes give the light button
  // the mockups use on dark surfaces. `dark` and `onDark` are one look; the two names say
  // where it is meant to sit.
  dark: "border-transparent bg-ink text-on-ink hover:bg-ink-2",
  // For bg-night areas with data-surface="dark" (and dark-theme pages): ink is light there
  // (#ECEDE7 against the mockup's #EFF0EB) and on-ink is night, 15:1 (9.8:1 on hover).
  onDark: "border-transparent bg-ink text-on-ink hover:bg-ink-2",
  onDarkOutline: "border-chalk text-ink hover:border-ink",
};

// Disabled stays readable instead of fading: chalk text is 4.71:1 on paper-2 (light) and
// 6.5:1 on night (dark scopes). No hover, no press, no pointer.
const disabledLight = "cursor-not-allowed border-line bg-paper-2 text-chalk";
const disabledDark = "cursor-not-allowed border-line text-chalk";

export interface ButtonClassOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  /** An icon with no visible text: a circle as tall as the size. Needs an aria-label. */
  iconOnly?: boolean;
}

/** The button look as a class string, for links and other elements that are not a Button. */
export function buttonClasses({
  variant = "primary",
  size = "md",
  disabled = false,
  iconOnly = false,
}: ButtonClassOptions = {}): string {
  const onDarkSurface = variant === "onDark" || variant === "onDarkOutline";
  return cx(
    base,
    iconOnly ? iconOnlySizes[size] : sizes[size],
    disabled ? (onDarkSurface ? disabledDark : disabledLight) : cx(interactive, variants[variant]),
  );
}

interface ButtonOwnProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Leading lucide icon, drawn at 16px (sm, md) or 18px (lg, xl), stroke 1.75. */
  icon?: LucideIcon;
  /** Trailing lucide icon. Never an arrow standing in for words. */
  iconEnd?: LucideIcon;
}

export type ButtonProps =
  | (ButtonOwnProps & { asChild?: false })
  | (Omit<ButtonOwnProps, "disabled" | "type"> & {
      /**
       * Style the single child element instead of rendering a <button>, so a next/link
       * looks like a button: <Button asChild><Link href="/studio">Open Studio</Link></Button>.
       * A link cannot be disabled, so `disabled` is not accepted here.
       */
      asChild: true;
      disabled?: never;
      type?: never;
    });

export function Button({
  variant = "primary",
  size = "md",
  icon: Icon,
  iconEnd: IconEnd,
  asChild = false,
  type,
  disabled,
  className,
  children,
  ...props
}: ButtonProps) {
  const ariaDisabled = props["aria-disabled"] === true || props["aria-disabled"] === "true";
  const iconOnly = !asChild && Icon !== undefined && IconEnd === undefined && children == null;
  const iconSize = iconSizes[size];
  const classes = cx(
    buttonClasses({ variant, size, disabled: disabled || ariaDisabled, iconOnly }),
    className,
  );
  const leading = Icon ? (
    <Icon size={iconSize} strokeWidth={1.75} aria-hidden className="shrink-0" />
  ) : null;
  const trailing = IconEnd ? (
    <IconEnd size={iconSize} strokeWidth={1.75} aria-hidden className="shrink-0" />
  ) : null;

  if (asChild) {
    return (
      <Slot.Root className={classes} {...props}>
        {leading}
        <Slot.Slottable>{children}</Slot.Slottable>
        {trailing}
      </Slot.Root>
    );
  }

  return (
    <button type={type ?? "button"} disabled={disabled} className={classes} {...props}>
      {leading}
      {children}
      {trailing}
    </button>
  );
}

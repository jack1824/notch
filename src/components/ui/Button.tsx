import type { ComponentProps, ReactNode, SyntheticEvent } from "react";
import type { LucideIcon } from "lucide-react";
import { Slot } from "radix-ui";

import { cx } from "@/lib/cx";

// The one button (docs/DESIGN_SYSTEM.md, Components: Button). Sizes and paddings come from
// the mockups: sm is the 40px toolbar and panel button (Main.dc.html:80, Workbench.dc.html:60,
// TechPack.dc.html:57), md the 44px page action (Workbench.dc.html:30-31, Studio.dc.html:66),
// header the 44px button with 15px text in the marketing and portfolio headers
// (Main.dc.html:40, Portfolio.dc.html:29-30), padded 24px like the marketing .btn
// (Main.dc.html:18), lg the 48px marketing button (Main.dc.html .btn), xl the 52px mobile
// save (MobileCapture.dc.html:48).

export type ButtonVariant =
  | "primary"
  | "accent"
  | "outline"
  | "quiet"
  | "dark"
  | "onDark"
  | "onDarkOutline"
  | "assistant";

export type ButtonSize = "sm" | "md" | "header" | "lg" | "xl";

// Every variant keeps a 1px border (transparent on filled ones) so a filled and an outlined
// button of the same size have the same box and sit level in a row. The weight is set per
// variant in buttonClasses.
const base =
  "inline-flex items-center justify-center gap-2 rounded-full border whitespace-nowrap";

// sm stays 40px to match the mockups; on touch screens touch-target grows its tap area to 44px.
const sizes: Record<ButtonSize, string> = {
  sm: "h-10 px-3.5 text-13 touch-target",
  md: "h-11 px-4.5 text-14",
  header: "h-11 px-6 text-15",
  lg: "h-12 px-6 text-15",
  xl: "h-13 px-7 text-16",
};

// Icon-only buttons (an icon and an aria-label, no text) are circles of the same height.
const iconOnlySizes: Record<ButtonSize, string> = {
  sm: "size-10 touch-target",
  md: "size-11",
  header: "size-11",
  lg: "size-12",
  xl: "size-13",
};

const iconSizes: Record<ButtonSize, number> = { sm: 16, md: 16, header: 16, lg: 18, xl: 18 };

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
  // The mockups outline this one in #62656F on night (Main.dc.html:225, Portfolio.dc.html:87).
  // chalk turns light in dark scopes, so the border uses chalk-fixed, which keeps #62656F
  // everywhere (3:1 on night). The text is ink, light there at 15:1.
  onDarkOutline: "border-chalk-fixed text-ink hover:border-ink",
  // An AI action (docs/DESIGN_SYSTEM.md, "AI actions"; Colorways.dc.html:42-44): a 1px dashed
  // indigo border, card fill and indigo text, with the notch mark before the label. Never the
  // screen's primary action, which stays the student's. Indigo on card is 10.1:1.
  assistant: "border-indigo bg-card text-indigo hover:bg-indigo-soft",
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
    // Set by variant, not by state, so a disabled button keeps its variant's weight. quiet is
    // 400 like every toolbar button in the mockups (Swatchbook.dc.html:19 .tb,
    // TechPack.dc.html:57-58, MotionAd.dc.html:17 .pill); the rest are 600 (Main.dc.html:18).
    variant === "quiet" ? "font-normal" : "font-semibold",
    disabled ? (onDarkSurface ? disabledDark : disabledLight) : cx(interactive, variants[variant]),
    variant === "assistant" && "border-dashed",
  );
}

// aria-disabled gives the disabled look but keeps the button focusable, so a screen reader
// can still reach it (and a tooltip can say why it is off). Unlike `disabled` it does not
// stop activation by itself, so these handlers do. A click, Enter and Space all arrive as a
// click. They are attached only while aria-disabled is set: they are functions, and a server
// component cannot pass a function to a DOM element, so a Button with aria-disabled must
// render inside a client component. That fits, since aria-disabled is client state (a form
// that is not complete yet); a button that is off for the whole render uses `disabled`.
function preventActivation(event: SyntheticEvent) {
  // On a <button>, this also stops a submit button from submitting its form.
  event.preventDefault();
}

function blockActivation(event: SyntheticEvent) {
  // Slot runs the child's own onClick before the Button's, so the guard has to act in the
  // capture phase: stopping propagation here means no onClick on the link runs, and
  // preventDefault keeps the browser from following the href.
  event.preventDefault();
  event.stopPropagation();
}

interface ButtonOwnProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Leading lucide icon, drawn at 16px (sm, md, header) or 18px (lg, xl), stroke 1.75. */
  icon?: LucideIcon;
  /** Trailing lucide icon. Never an arrow standing in for words. */
  iconEnd?: LucideIcon;
}

// Something has to give the button its accessible name. Text children do; a button without
// children (an icon-only circle) must pass aria-label or aria-labelledby instead, and leaving
// both out is a type error (docs/DESIGN_SYSTEM.md, Accessibility). A wrapper that forwards
// its own children passes them explicitly, which counts as naming the button.
// TypeScript reports a failed union against its last member, so the order here makes an
// unnamed icon button fail with "Property 'aria-label' is missing".
type ButtonName =
  | { children: ReactNode }
  | { children?: never; "aria-labelledby": string }
  | { children?: never; "aria-label": string };

export type ButtonProps =
  | (Omit<ButtonOwnProps, "disabled" | "type"> & {
      /**
       * Style the single child element instead of rendering a <button>, so a next/link
       * looks like a button: <Button asChild><Link href="/studio">Open Studio</Link></Button>.
       * A link cannot be disabled, so `disabled` is not accepted here; aria-disabled is,
       * and blocks the link. The link's own text names it.
       */
      asChild: true;
      disabled?: never;
      type?: never;
    })
  | (ButtonOwnProps & { asChild?: false } & ButtonName);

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
  ) : variant === "assistant" ? (
    <AssistantMark />
  ) : null;
  const trailing = IconEnd ? (
    <IconEnd size={iconSize} strokeWidth={1.75} aria-hidden className="shrink-0" />
  ) : null;

  if (asChild) {
    return (
      <Slot.Root
        className={classes}
        {...props}
        onClickCapture={ariaDisabled ? blockActivation : props.onClickCapture}
      >
        {leading}
        <Slot.Slottable>{children}</Slot.Slottable>
        {trailing}
      </Slot.Root>
    );
  }

  return (
    <button
      type={type ?? "button"}
      disabled={disabled}
      className={classes}
      {...props}
      onClick={ariaDisabled ? preventActivation : props.onClick}
    >
      {leading}
      {children}
      {trailing}
    </button>
  );
}

/**
 * The notch mark of the `assistant` variant: 12px, always indigo (docs/DESIGN_SYSTEM.md, "AI
 * output"), never the project accent. Decorative: the label names the action.
 */
function AssistantMark() {
  return (
    <svg width={12} height={12} viewBox="0 0 18 18" aria-hidden="true" className="shrink-0">
      <path d="M1 2 L17 2 L9 16 Z" className="fill-indigo" />
    </svg>
  );
}

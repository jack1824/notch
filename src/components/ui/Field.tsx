import { ChevronDown } from "lucide-react";
import type { ComponentProps, ReactNode, Ref } from "react";
import { cx } from "@/lib/cx";

// Form controls for the Studio, from the mockups: the motion ad's text field (1px ink border,
// card fill, 44px, 15px; MotionAd.dc.html:73), the Swatchbook's "Add to project" select (ink
// border, paper fill, 44px; Swatchbook.dc.html:98), the capture sheet's note field (1px line
// border, card fill, 48px; MobileCapture.dc.html:46), the Workbench checklist's 18px
// checkboxes in the project color (Workbench.dc.html:64) and the depth slider
// (MotionAd.dc.html:70). Native elements throughout, so keyboard, autofill and screen readers
// work as expected; square corners, as panels and inputs are in the design system.

export type ControlSize = "md" | "lg";
export type ControlBorder = "ink" | "line";

const HEIGHT: Record<ControlSize, string> = { md: "h-11", lg: "h-12" };
const BORDER: Record<ControlBorder, string> = { ink: "border-ink", line: "border-line hover:border-chalk" };

/** The shared box of text fields and selects. */
export function controlClasses({
  size = "md",
  border = "ink",
  fill = "card",
}: { size?: ControlSize; border?: ControlBorder; fill?: "card" | "paper" } = {}): string {
  return cx(
    "w-full min-w-0 border px-3 text-15 text-ink transition-colors placeholder:text-chalk",
    "disabled:cursor-not-allowed disabled:bg-paper-2 disabled:text-chalk",
    fill === "card" ? "bg-card" : "bg-paper",
    HEIGHT[size],
    BORDER[border],
  );
}

export interface FieldProps {
  /** The visible label. */
  label: ReactNode;
  /**
   * "caption" is the 13px ink-2 label over selects and notes (Swatchbook.dc.html:97,
   * MobileCapture.dc.html:45); "strong" the 14px 600 label of tool settings
   * (MotionAd.dc.html:69, :72). Default "caption".
   */
  labelStyle?: "caption" | "strong";
  /**
   * A short line under the control. It sits outside the label, so it is not part of the
   * control's name: give it a `hintId` and point the control's `aria-describedby` at it.
   */
  hint?: ReactNode;
  /** The id of the hint line, for the control's `aria-describedby`. */
  hintId?: string;
  className?: string;
  /** The control. The label wraps it, so it is named without an id. */
  children: ReactNode;
}

/**
 * A label stacked over its control: `<Field label="Add to project"><Select>…</Select></Field>`.
 * With a hint: `<Field label="Username" hint="…" hintId={id}><TextInput aria-describedby={id} /></Field>`.
 */
export function Field({ label, labelStyle = "caption", hint, hintId, className, children }: FieldProps) {
  const gap = labelStyle === "strong" ? "gap-2" : "gap-1.5";
  return (
    <div className={cx("flex flex-col", gap, className)}>
      <label className={cx("flex flex-col", gap)}>
        <span className={labelStyle === "strong" ? "text-14 font-semibold text-ink" : "text-13 text-ink-2"}>
          {label}
        </span>
        {children}
      </label>
      {hint ? (
        <span id={hintId} className="text-13 text-ink-2">
          {hint}
        </span>
      ) : null}
    </div>
  );
}

export interface TextInputProps extends Omit<ComponentProps<"input">, "size"> {
  size?: ControlSize;
  border?: ControlBorder;
  ref?: Ref<HTMLInputElement>;
}

export function TextInput({ size, border, className, type = "text", ...props }: TextInputProps) {
  return <input type={type} className={cx(controlClasses({ size, border }), className)} {...props} />;
}

export interface TextAreaProps extends ComponentProps<"textarea"> {
  border?: ControlBorder;
  ref?: Ref<HTMLTextAreaElement>;
}

export function TextArea({ border = "line", className, rows = 4, ...props }: TextAreaProps) {
  return (
    <textarea
      rows={rows}
      className={cx(controlClasses({ border }), "h-auto py-2.5 leading-[1.55]", className)}
      {...props}
    />
  );
}

export interface SelectProps extends Omit<ComponentProps<"select">, "size"> {
  size?: ControlSize;
  border?: ControlBorder;
  /** "paper" as the Swatchbook panel's select (it sits on a card panel). Default "paper". */
  fill?: "card" | "paper";
  ref?: Ref<HTMLSelectElement>;
}

/**
 * A native select with the Notch box and a chevron. A choice too long for the box ends in
 * an ellipsis before the chevron (the tools' 220px project switchers).
 */
export function Select({ size, border, fill = "paper", className, children, ...props }: SelectProps) {
  return (
    <span className={cx("relative block", className)}>
      <select
        className={cx(controlClasses({ size, border, fill }), "cursor-pointer appearance-none truncate pr-10")}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        size={16}
        strokeWidth={1.75}
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-2"
      />
    </span>
  );
}

export interface CheckboxProps extends Omit<ComponentProps<"input">, "type" | "size"> {
  /** The label beside the box. */
  children: ReactNode;
  /**
   * "accent" ticks in the project color, as the Workbench checklist (Workbench.dc.html:64);
   * "indigo" everywhere else (MotionAd.dc.html:88). Default "indigo".
   */
  tone?: "accent" | "indigo";
  /** Classes for the label row. */
  className?: string;
  ref?: Ref<HTMLInputElement>;
}

/** An 18px native checkbox and its label, as one 44px row on touch screens. */
export function Checkbox({ children, tone = "indigo", className, ...props }: CheckboxProps) {
  return (
    <label className={cx("flex min-h-11 cursor-pointer items-center gap-2.5 text-14 text-ink lg:min-h-0", className)}>
      <input
        type="checkbox"
        className={cx(
          "size-[18px] shrink-0 cursor-pointer",
          tone === "accent" ? "accent-accent" : "accent-indigo",
        )}
        {...props}
      />
      <span>{children}</span>
    </label>
  );
}

export type RangeProps = Omit<ComponentProps<"input">, "type"> & { ref?: Ref<HTMLInputElement> };

/** A native slider in indigo (MotionAd.dc.html:70), 44px tall so it is easy to grab. */
export function Range({ className, ...props }: RangeProps) {
  return <input type="range" className={cx("h-11 w-full cursor-pointer accent-indigo", className)} {...props} />;
}

import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";
import { AssistantMark } from "./AssistantMark";

// An AI action (docs/DESIGN_SYSTEM.md, "AI actions"; Colorways.dc.html:42-44): a 40px pill
// with a 1px dashed indigo border, card fill, indigo 13px 600 text and the 12px notch mark
// before the label. Never a primary button: the primary action on a screen stays the
// student's. Meant to become the Button `assistant` variant (src/components/ui/Button.tsx);
// it lives here until then. A real <button>; 44px hit area on touch screens.

export type AssistantButtonProps = Omit<ComponentProps<"button">, "type">;

export function AssistantButton({ className, children, disabled, ...props }: AssistantButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      className={cx(
        "touch-target inline-flex h-10 items-center justify-center gap-2 rounded-full border border-dashed px-4 text-13 font-semibold whitespace-nowrap",
        disabled
          ? "cursor-not-allowed border-line bg-paper-2 text-chalk"
          : "cursor-pointer border-indigo bg-card text-indigo transition-colors hover:bg-indigo-soft motion-safe:active:translate-y-px",
        className,
      )}
      {...props}
    >
      <AssistantMark size={12} />
      {children}
    </button>
  );
}

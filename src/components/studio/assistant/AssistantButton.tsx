import type { ComponentProps } from "react";
import { Button } from "@/components/ui/Button";

// An AI action (docs/DESIGN_SYSTEM.md, "AI actions"; Colorways.dc.html:42-44): the Button
// `assistant` variant at the 40px size, a 1px dashed indigo border, card fill, indigo 13px 600
// text and the 12px notch mark before the label. Never a primary button: the primary action on
// a screen stays the student's. A real <button>; 44px hit area on touch screens.

export type AssistantButtonProps = Omit<ComponentProps<"button">, "type" | "children"> & { children: ComponentProps<"button">["children"] };

export function AssistantButton({ children, ...props }: AssistantButtonProps) {
  return (
    <Button variant="assistant" size="sm" {...props}>
      {children}
    </Button>
  );
}

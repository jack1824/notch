"use client";

import type { ReactNode } from "react";
import { useCapture } from "@/components/studio/StudioUI";
import { Button } from "@/components/ui/Button";

// A new student's Swatchbook (docs/SCREENS.md §5, empty state): the dotted canvas with one
// line on how saving works and the button that opens the capture sheet.

export function SwatchbookEmpty({ children }: { children?: ReactNode }) {
  const capture = useCapture();
  return (
    <div className="relative flex min-h-[420px] flex-1 items-center justify-center border-t border-line bg-canvas pattern-dots px-6 py-16 max-lg:h-[60dvh]">
      <div className="flex max-w-[420px] flex-col items-center gap-6 text-center">
        <p className="text-18 text-ink-2">
          Save your first reference. Drop images here, or share from Instagram on your phone.
        </p>
        <Button variant="primary" size="md" onClick={capture.open}>
          Save a reference
        </Button>
      </div>
      {children}
    </div>
  );
}

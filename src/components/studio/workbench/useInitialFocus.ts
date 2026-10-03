"use client";

import { useEffect, type RefObject } from "react";

// Where focus starts in a Workbench sheet (the name field, the safe answer of a confirm). The
// Sheet first records what had focus, for focus to return there when it closes, and focuses
// its first control; this moves focus on a frame later. (autoFocus would land before the Sheet
// records, and focus would have nowhere to return.)
export function useInitialFocus(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => ref.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [ref]);
}

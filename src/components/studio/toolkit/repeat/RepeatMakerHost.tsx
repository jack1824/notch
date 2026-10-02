"use client";

import { useState } from "react";
import type { RepeatMakerView } from "@/lib/data/repeat";
import { RepeatMaker } from "./RepeatMaker";

// The Repeat Maker of one project (the page keys this by project). Each repeat the student
// opens (?repeat=, ?new=1) starts a fresh tool, except one change: when the tool's own save
// puts the new repeat's id in the address (so a reload opens it), the same tool stays, with
// its motif, settings and export choices as they are.

export interface RepeatMakerHostProps {
  view: RepeatMakerView;
  /** What the address asked for: "<repeat id>:" , ":new" or ":" (the project's newest). */
  request: string;
  className?: string;
}

interface Opened {
  request: string;
  /** The tool's key: a new one for each repeat opened. */
  key: string;
  /** The repeat the tool last saved. */
  savedId: string | null;
}

export function RepeatMakerHost({ view, request, className }: RepeatMakerHostProps) {
  const [opened, setOpened] = useState<Opened>({ request, key: request, savedId: null });
  let current = opened;
  if (request !== opened.request) {
    // The address now names the repeat this tool saved: nothing to open again.
    const own = view.repeat !== null && view.repeat.id === opened.savedId;
    current = own ? { ...opened, request } : { request, key: request, savedId: null };
    setOpened(current);
  }
  return (
    <RepeatMaker
      key={current.key}
      view={view}
      onSaved={(savedId) => setOpened((state) => (state.key === current.key ? { ...state, savedId } : state))}
      className={className}
    />
  );
}

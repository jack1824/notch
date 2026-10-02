"use client";

import { Check } from "lucide-react";
import { saveLabel } from "@/lib/research/labels";
import type { Resource } from "@/lib/research/types";
import { cx } from "@/lib/cx";
import type { SaveState } from "./useResourceSaves";

// One tap to save a resource (the research judge report §1.4). "In your Swatchbook" replaces it
// once saved. A real button with a 44px hit area on touch screens.

export interface SaveButtonProps {
  resource: Resource;
  state: SaveState | undefined;
  onSave: (resource: Resource) => void;
  className?: string;
}

export function SaveButton({ resource, state, onSave, className }: SaveButtonProps) {
  if (state === "saved") {
    return (
      <span className={cx("inline-flex h-9 items-center gap-1 text-13 text-ink-2", className)}>
        <Check size={14} strokeWidth={1.75} aria-hidden />
        In your Swatchbook
      </span>
    );
  }
  const saving = state === "saving";
  return (
    <button
      type="button"
      onClick={() => onSave(resource)}
      disabled={saving}
      aria-label={`${saveLabel(resource)}: ${resource.title}`}
      className={cx(
        "touch-target inline-flex h-9 items-center text-13 font-semibold transition-colors",
        saving ? "cursor-wait text-ink-2" : "cursor-pointer text-indigo hover:text-indigo-hover hover:underline",
        className,
      )}
    >
      {saving ? "Saving" : saveLabel(resource)}
    </button>
  );
}

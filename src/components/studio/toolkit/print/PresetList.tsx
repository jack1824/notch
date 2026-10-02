"use client";

import { useId } from "react";
import { cx } from "@/lib/cx";
import { EXPORT_PRESETS, type PresetId } from "@/lib/print";
import { presetMeta } from "./settings";

// "What are you printing?" (PrintStudio.dc.html:37-44): the seven presets as buttons with the
// preset's name and its size or format in mono, the chosen one in ink. Below xl they sit two
// or three to a row.

export interface PresetListProps {
  value: PresetId;
  onChange: (preset: PresetId) => void;
  disabled?: boolean;
  className?: string;
}

export function PresetList({ value, onChange, disabled = false, className }: PresetListProps) {
  const labelId = useId();
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <span id={labelId} className="pb-1.5 text-14 font-semibold">
        What are you printing?
      </span>
      <div role="group" aria-labelledby={labelId} className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-1">
        {EXPORT_PRESETS.map((preset) => {
          const chosen = preset.id === value;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={chosen}
              disabled={disabled}
              onClick={() => onChange(preset.id)}
              className={cx(
                "flex min-h-11 cursor-pointer flex-col items-start gap-0.5 border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed",
                chosen ? "border-ink bg-ink text-on-ink" : "border-line bg-card text-ink hover:border-chalk",
              )}
            >
              <span className="text-14 font-semibold">{preset.label}</span>
              <span className={cx("font-mono text-11", chosen ? "text-on-ink/80" : "text-ink-2")}>{presetMeta(preset.id)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

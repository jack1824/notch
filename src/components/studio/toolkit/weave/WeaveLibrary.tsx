"use client";

import { cx } from "@/lib/cx";
import { WEAVE_PRESETS, type PresetId } from "@/lib/weave";

// "Weave library" (WeaveStudio.dc.html:36-45): the plan's eight weaves (plain, 2/1 and 2/2
// twill, 3/1 twill, basket, 5-end and 8-end satin, basic dobby; docs/BRANCH_AI_PLAN.md §4.3),
// each a 44px button with its name and loom in mono. The weave the draft still is shows in ink
// (aria-pressed); once the student changes a cell none does. From 1280 it is the mockup's
// 200px column; narrower, the weaves sit in one row that scrolls sideways above the editor.

export interface WeaveLibraryProps {
  /** The library weave the draft is, or null. */
  current: PresetId | null;
  onPick: (id: PresetId) => void;
  className?: string;
}

export function WeaveLibrary({ current, onPick, className }: WeaveLibraryProps) {
  return (
    <section aria-labelledby="weave-library" className={cx("flex min-w-0 flex-col gap-2", className)}>
      <h2 id="weave-library" className="pb-1 text-14 font-semibold">
        Weave library
      </h2>
      <ul className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 sm:-mx-5 sm:px-5 xl:mx-0 xl:flex-col xl:overflow-visible xl:px-0 xl:pb-0">
        {WEAVE_PRESETS.map((preset) => {
          const on = preset.id === current;
          return (
            <li key={preset.id} className="shrink-0 snap-start">
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onPick(preset.id)}
                className={cx(
                  "flex min-h-11 w-full cursor-pointer flex-col items-start gap-0.5 border px-3 py-2.5 text-left transition-colors",
                  on ? "border-ink bg-ink text-on-ink" : "border-line bg-card text-ink hover:border-chalk",
                )}
              >
                <span className="text-14 font-semibold whitespace-nowrap">{preset.name}</span>
                <span className="font-mono text-11 whitespace-nowrap opacity-80">{preset.meta}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="pt-1 text-13 leading-normal text-ink-2 xl:pt-2.5">
        Start from a base weave, then click cells in the threading, tie-up or treadling to make it your own.
      </p>
    </section>
  );
}

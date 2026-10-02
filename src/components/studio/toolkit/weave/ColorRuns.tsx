"use client";

import { Plus, X } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ColorDot } from "@/components/ui/ColorDot";
import { cx } from "@/lib/cx";
import type { PaletteColor } from "@/lib/types";
import { isHex, normalizeHex, runsLength, type ColorRun } from "@/lib/weave";
import { NumberInput } from "./NumberInput";

// The warp or weft color sequence (docs/BRANCH_AI_PLAN.md §4.3, "Warp and weft color
// sequences"; it replaces the mockup's one "Madder stripe in the warp" checkbox,
// WeaveStudio.dc.html:83-86, which is a warp of 6 indigo and 2 madder). Each run is a color
// and a count of threads; the sequence repeats across the cloth, so the line over it says how
// often. A color is picked with the browser's color picker or typed as a hex code; the
// project's palette adds a run in one tap. The engine cleans the runs (merging neighbours of
// the same color) and needs at least one, so the last run cannot be removed.

/** The most runs one sequence offers. */
const MAX_RUNS = 24;
const MAX_COUNT = 400;

export interface ColorRunsProps {
  system: "warp" | "weft";
  runs: readonly ColorRun[];
  onChange: (runs: ColorRun[]) => void;
  /** The project's named colors, offered as quick picks. */
  palette: readonly PaletteColor[];
}

function HexField({ hex, label, onCommit }: { hex: string; label: string; onCommit: (hex: string) => void }) {
  const [text, setText] = useState(hex);
  const [shown, setShown] = useState(hex);
  if (shown !== hex) {
    setShown(hex);
    setText(hex);
  }
  const valid = isHex(text) || isHex(`#${text}`);

  function commit() {
    const candidate = text.startsWith("#") ? text : `#${text}`;
    if (isHex(candidate)) {
      const clean = normalizeHex(candidate);
      setText(clean);
      if (clean !== hex) onCommit(clean);
    } else setText(hex);
  }

  return (
    <input
      type="text"
      aria-label={label}
      aria-invalid={!valid || undefined}
      spellCheck={false}
      autoComplete="off"
      maxLength={7}
      value={text}
      onChange={(event) => setText(event.target.value.trim())}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit();
        } else if (event.key === "Escape") setText(hex);
      }}
      className="h-10 w-20 min-w-0 border border-line bg-card px-2 font-mono text-13 text-ink uppercase hover:border-chalk aria-invalid:border-ink pointer-coarse:h-11"
    />
  );
}

export function ColorRuns({ system, runs, onChange, palette }: ColorRunsProps) {
  const headingId = useId();
  const word = system === "warp" ? "Warp" : "Weft";
  const unit = system === "warp" ? "ends" : "picks";
  const repeat = runsLength(runs);

  const update = (index: number, patch: Partial<ColorRun>) =>
    onChange(runs.map((run, i) => (i === index ? { ...run, ...patch } : run)));
  const add = (hex: string) => onChange([...runs, { hex, count: 2 }].slice(0, MAX_RUNS));

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id={headingId} className="text-14 font-semibold">
          {word} colors
        </h3>
        <span className="font-mono text-12 text-chalk">
          Repeats every {repeat} {repeat === 1 ? unit.slice(0, -1) : unit}
        </span>
      </div>
      <ol className="flex flex-col gap-2">
        {runs.map((run, index) => {
          const n = index + 1;
          return (
            <li key={index} className="flex items-center gap-2">
              <input
                type="color"
                aria-label={`${word} color ${n}`}
                value={run.hex.toLowerCase()}
                onChange={(event) => update(index, { hex: normalizeHex(event.target.value) })}
                className="h-10 w-10 shrink-0 cursor-pointer border border-line bg-card p-0.5 pointer-coarse:size-11"
              />
              <HexField
                hex={run.hex}
                label={`${word} color ${n}, hex code`}
                onCommit={(hex) => update(index, { hex })}
              />
              <NumberInput
                aria-label={`${word} color ${n}, ${unit}`}
                value={run.count}
                min={1}
                max={MAX_COUNT}
                onCommit={(count) => update(index, { count })}
                className="w-13 border-line hover:border-chalk"
              />
              <span aria-hidden="true" className="text-13 text-ink-2">
                {unit}
              </span>
              <button
                type="button"
                aria-label={`Remove ${system} color ${n}`}
                aria-disabled={runs.length === 1 || undefined}
                onClick={() => (runs.length === 1 ? undefined : onChange(runs.filter((_, i) => i !== index)))}
                className={cx(
                  "touch-target ml-auto grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink",
                  "aria-disabled:cursor-not-allowed aria-disabled:text-chalk aria-disabled:hover:bg-transparent",
                )}
              >
                <X size={16} strokeWidth={1.75} aria-hidden />
              </button>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button
          variant="quiet"
          size="sm"
          icon={Plus}
          aria-disabled={runs.length >= MAX_RUNS || undefined}
          onClick={() => add(runs.at(-1)?.hex ?? "#E6DCC8")}
        >
          Add a color
        </Button>
        {palette.length > 0 ? (
          <div
            role="group"
            aria-label={`Add a project color to the ${system}`}
            className="flex flex-wrap gap-2 pointer-coarse:gap-4"
          >
            {palette.slice(0, 6).map((color) => (
              <ColorDot
                key={color.hex}
                shape="square"
                name={color.name}
                hex={color.hex}
                onClick={() => (runs.length >= MAX_RUNS ? undefined : add(color.hex))}
              />
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

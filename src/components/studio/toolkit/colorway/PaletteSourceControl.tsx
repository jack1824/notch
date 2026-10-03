"use client";

import { CircleAlert, X } from "lucide-react";
import { useId, useMemo, useState, type FormEvent } from "react";
import { AssistantButton } from "@/components/studio/assistant/AssistantButton";
import { AssistantMark } from "@/components/studio/assistant/AssistantMark";
import { Button } from "@/components/ui/Button";
import type { SuggestedPalette } from "@/lib/ai/capabilities/palette-suggestions";
import { Select, TextInput } from "@/components/ui/Field";
import { HEX_HINT, manualColor, type PaletteSource, type PaletteSourceKind } from "@/lib/colorway";
import { cx } from "@/lib/cx";
import type { PaletteColor } from "@/lib/types";
import { distinctLabels } from "./model";

// "Palette source" (Colorways.dc.html:36-45): where the colorways' colors come from, the
// project's palette first, then the Swatchbook's pictures, then "Pick colors myself", which
// opens a small editor for the student's own colors (a hex code or the browser's picker).
// The Assistant's "Suggest palettes from my references" sits beside it, the Button
// `assistant` variant (docs/DESIGN_SYSTEM.md, "AI actions"): the palette chore reads the colors
// of the student's own references and its palettes join the select as Assistant palettes,
// each listed under the control with its name, colors and what it draws from, marked as the
// Assistant's and logged in the project's AI log.

const GROUPS: { kind: PaletteSourceKind; label: string }[] = [
  { kind: "project", label: "Project palettes" },
  { kind: "swatchbook", label: "Swatchbook palettes" },
  { kind: "assistant", label: "Assistant palettes" },
  { kind: "manual", label: "Your own colors" },
];

/** The most colors a hand-picked palette holds (the engine maps up to 16 source colors). */
export const MAX_MANUAL = 16;

export interface PaletteSourceControlProps {
  options: readonly PaletteSource[];
  value: string;
  onChange: (id: string) => void;
  manual: readonly PaletteColor[];
  onAddManual: (color: PaletteColor) => void;
  onRemoveManual: (hex: string) => void;
  /** The Assistant's palette chore: its state, the palettes it suggested, and how to ask. */
  suggest: {
    status: "idle" | "working" | "problem" | "done";
    message: string | null;
    cached: boolean;
    palettes: readonly SuggestedPalette[];
    onSuggest: () => void;
  };
  className?: string;
}

export function PaletteSourceControl({
  options,
  value,
  onChange,
  manual,
  onAddManual,
  onRemoveManual,
  suggest,
  className,
}: PaletteSourceControlProps) {
  const assistantHintId = useId();
  const hexHintId = useId();
  const [hex, setHex] = useState("");
  const [picker, setPicker] = useState("#8E3328");
  const [problem, setProblem] = useState<string | null>(null);
  const manualOn = options.find((option) => option.id === value)?.kind === "manual";
  // Two palettes can share a label (two posts from one site); each option says which it is.
  const labels = useMemo(() => distinctLabels(options), [options]);
  const full = manual.length >= MAX_MANUAL;

  function add(input: string) {
    const color = manualColor(input);
    if (!color) {
      setProblem(HEX_HINT);
      return;
    }
    if (manual.some((existing) => existing.hex === color.hex)) {
      setProblem(`${color.hex} is in your colors already.`);
      return;
    }
    onAddManual(color);
    setHex("");
    setProblem(null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    add(hex);
  }

  return (
    <div className={cx("flex flex-col gap-3", className)}>
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
        <label className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2.5">
          <span className="text-14 font-semibold text-ink">Palette source</span>
          <Select fill="card" value={value} onChange={(event) => onChange(event.target.value)} className="w-full sm:w-[300px]">
            {GROUPS.map((group) => {
              const inGroup = options.filter((option) => option.kind === group.kind);
              if (inGroup.length === 0) return null;
              return (
                <optgroup key={group.kind} label={group.label}>
                  {inGroup.map((option) => (
                    <option key={option.id} value={option.id}>
                      {labels.get(option.id) ?? option.label}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </Select>
        </label>
        <span className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2.5">
          <AssistantButton
            onClick={suggest.onSuggest}
            aria-disabled={suggest.status === "working" || undefined}
            aria-describedby={suggest.status === "problem" || suggest.status === "working" ? assistantHintId : undefined}
            className="self-start"
          >
            {suggest.status === "working" ? "Suggesting palettes" : suggest.status === "done" ? "Suggest again" : "Suggest palettes from my references"}
          </AssistantButton>
          {suggest.status === "working" ? (
            <span id={assistantHintId} role="status" className="text-12 text-ink-2">
              Reading the colors of your references
            </span>
          ) : suggest.status === "problem" ? (
            <span id={assistantHintId} role="alert" className="text-13 text-ink">
              {suggest.message}
            </span>
          ) : null}
        </span>
      </div>

      {suggest.palettes.length > 0 ? (
        <AssistantPalettes palettes={suggest.palettes} options={options} value={value} onChange={onChange} cached={suggest.cached} />
      ) : null}

      {manualOn ? (
        <div className="flex flex-col gap-2.5 border border-line bg-card p-3.5">
          <p className="text-13 text-ink-2">
            {manual.length === 0
              ? "Add the colors for your colorways. Each one you add can become a ground or a motif color."
              : `${manual.length} ${manual.length === 1 ? "color" : "colors"} picked.`}
          </p>
          {manual.length > 0 ? (
            <ul className="flex flex-wrap gap-2" aria-label="Your colors">
              {manual.map((color) => (
                <li key={color.hex} className="flex h-8 items-center gap-2 border border-line bg-paper pr-1 pl-1.5">
                  <span
                    aria-hidden="true"
                    className="size-5 border border-line forced-color-adjust-none"
                    style={{ backgroundColor: color.hex }}
                  />
                  <span className="font-mono text-12 text-ink">
                    {color.name} {color.hex}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${color.name}, ${color.hex}`}
                    onClick={() => onRemoveManual(color.hex)}
                    className="touch-target grid size-6 cursor-pointer place-items-center text-ink-2 transition-colors hover:text-ink"
                  >
                    <X size={14} strokeWidth={1.75} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <form onSubmit={submit} className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1.5">
                <span className="text-13 text-ink-2">Hex code</span>
                <TextInput
                  value={hex}
                  onChange={(event) => {
                    setHex(event.target.value);
                    setProblem(null);
                  }}
                  placeholder="#8E3328"
                  maxLength={7}
                  spellCheck={false}
                  autoComplete="off"
                  disabled={full}
                  aria-invalid={problem ? true : undefined}
                  aria-describedby={problem ? hexHintId : undefined}
                  className="w-32 font-mono text-14"
                />
              </label>
              <Button type="submit" variant="outline" size="md" disabled={full}>
                Add color
              </Button>
              <label className="flex items-center gap-2 text-13 text-ink-2">
                <input
                  type="color"
                  value={picker}
                  disabled={full}
                  onChange={(event) => setPicker(event.target.value)}
                  className="h-11 w-11 cursor-pointer border border-line bg-card p-1"
                />
                <span>Or pick one</span>
              </label>
              <Button type="button" variant="quiet" size="md" disabled={full} onClick={() => add(picker)}>
                Add picked color
              </Button>
            </div>
            {problem ? (
              <span id={hexHintId} role="alert" className="flex items-start gap-1.5 text-13 text-ink">
                <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="mt-px shrink-0" />
                {problem}
              </span>
            ) : null}
            {full ? <span className="text-13 text-ink-2">That is {MAX_MANUAL} colors, the most a colorway can map.</span> : null}
          </form>
        </div>
      ) : null}
    </div>
  );
}

/** The Assistant's palettes, each a choice for the colorways: its name, colors, and what it draws from. */
function AssistantPalettes({
  palettes,
  options,
  value,
  onChange,
  cached,
}: {
  palettes: readonly SuggestedPalette[];
  options: readonly PaletteSource[];
  value: string;
  onChange: (id: string) => void;
  cached: boolean;
}) {
  const headingId = useId();
  // The select's Assistant options, in the order suggested (a palette the select already had is not repeated there).
  const assistantOptions = options.filter((option) => option.kind === "assistant");
  const optionFor = (palette: SuggestedPalette) => {
    const signature = palette.colors.map((color) => color.hex.toUpperCase()).sort().join(",");
    return options.find((option) => option.colors.map((color) => color.hex.toUpperCase()).sort().join(",") === signature) ?? null;
  };
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2 border border-line bg-card p-3.5">
      <div className="flex items-center gap-2">
        <AssistantMark size={14} />
        <h3 id={headingId} className="text-14 font-semibold">
          Palettes from your references
        </h3>
        <span className="ml-auto text-13 text-ink-2">Assistant</span>
      </div>
      <ul className="flex flex-col">
        {palettes.map((palette, index) => {
          const option = optionFor(palette);
          const chosen = option !== null && option.id === value;
          return (
            <li key={`${palette.name}-${index}`} className="flex flex-col gap-1.5 border-t border-line py-2.5 sm:flex-row sm:items-center sm:gap-3">
              <span className="flex shrink-0" aria-hidden="true">
                {palette.colors.map((color) => (
                  <span key={color.hex} className="size-6 border border-line forced-color-adjust-none" style={{ backgroundColor: color.hex }} />
                ))}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-14 font-semibold">{palette.name}</span>
                <span className="text-13 text-ink-2">{palette.note}</span>
                <span className="sr-only">Colors: {palette.colors.map((color) => color.name).join(", ")}.</span>
              </span>
              {option ? (
                <Button
                  variant={chosen ? "dark" : "quiet"}
                  size="sm"
                  aria-pressed={chosen}
                  onClick={() => onChange(option.id)}
                  className="self-start sm:self-center"
                >
                  {chosen ? "In use" : "Use this palette"}
                </Button>
              ) : (
                <span className="text-13 text-ink-2">Already in the list</span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-12 text-chalk">
        {cached
          ? "Logged in this project's AI log. Same request as before, so it did not count again."
          : "Logged in this project's AI log."}{" "}
        {assistantOptions.length > 0 ? "They are in the palette list as Assistant palettes until you leave the page." : null}
      </p>
    </section>
  );
}

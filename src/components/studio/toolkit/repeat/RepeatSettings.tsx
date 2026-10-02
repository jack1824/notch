"use client";

import { useId } from "react";
import { Range, Select } from "@/components/ui/Field";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { cx } from "@/lib/cx";
import { FABRIC_WIDTHS, fabricWidthLabel, formatCm, REPEAT_LAYOUTS, type RepeatLayout } from "@/lib/repeat";
import { DPI_CHOICES, draftPixels, tileSizeChoices, withLayout, withTileWidth, type RepeatDraft } from "./draft";
import { ProblemNote } from "../print/ProblemNote";
import { NumberField } from "./NumberField";

// The repeat's settings (RepeatMaker.dc.html:73-91, and the controls docs/SCREENS.md §15 lists
// that the mockup leaves out): the layout as the mockup's two-column pills, with a custom
// drop or step; the tile's size on the fabric as the mockup's pills (plus the sizes that fit
// the fabric whole) and its width and height in cm; the motif's scale, rotation and spacing;
// the fabric width the fit check runs against; and the export DPI with the file's pixel size.
// Every change shows in the preview and the print check at once.

export interface RepeatSettingsProps {
  /**
   * "main" is the mockup's part, over the print check (layout, tile size, motif scale);
   * "more" the rest, under it (rotation, spacing, fabric width, resolution). Default "all".
   */
  part?: "main" | "more" | "all";
  draft: RepeatDraft;
  onChange: (draft: RepeatDraft) => void;
  /** Plain sentences from validateRepeatSpec, shown where they apply. */
  problems: readonly string[];
  locked?: boolean;
  className?: string;
}

function Slider({
  label,
  value,
  display,
  min,
  max,
  step = 1,
  onValue,
  disabled,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step?: number;
  onValue: (value: number) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-14 font-semibold">
          {label}
        </label>
        <span className="font-mono text-12 text-ink-2">{display}</span>
      </div>
      <Range
        id={id}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={display}
        onChange={(event) => onValue(Number(event.target.value))}
      />
    </div>
  );
}

export function RepeatSettings({ part = "all", draft, onChange, problems, locked = false, className }: RepeatSettingsProps) {
  const layoutId = useId();
  const sizeId = useId();
  const set = (patch: Partial<RepeatDraft>) => onChange({ ...draft, ...patch });
  const pixels = draftPixels(draft);
  const sizes = tileSizeChoices(draft);
  const standard = FABRIC_WIDTHS.some((width) => Math.abs(width.cm - draft.fabricWidthCm) <= 0.5);
  const sizeProblems = problems.filter((problem) => /tile|device|DPI/i.test(problem));
  const offsetProblems = problems.filter((problem) => /drop|step/i.test(problem));

  const main = part !== "more";
  const more = part !== "main";
  return (
    <div className={cx("flex flex-col gap-4", className)}>
      {main ? (
        <>
          <div className="flex flex-col gap-2">
            <span id={layoutId} className="text-14 font-semibold">
              Layout
            </span>
            <OptionGroup
              aria-labelledby={layoutId}
              aria-label="Layout"
              layout="grid"
              options={REPEAT_LAYOUTS.map((option) => ({ value: option.id, label: option.label, disabled: locked }))}
              value={draft.layout}
              onValueChange={(layout: RepeatLayout) => onChange(withLayout(draft, layout))}
            />
            {draft.layout === "custom" ? (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <NumberField
                  label="Drop"
                  unit="%"
                  value={draft.offsetYPct}
                  min={0}
                  max={100}
                  step={1}
                  disabled={locked}
                  onValue={(value) => set({ offsetYPct: value })}
                />
                <NumberField
                  label="Step"
                  unit="%"
                  value={draft.offsetXPct}
                  min={0}
                  max={100}
                  step={1}
                  disabled={locked}
                  onValue={(value) => set({ offsetXPct: value })}
                />
                {offsetProblems.length ? (
                  <ProblemNote size={12} role="alert" className="col-span-2">
                    {offsetProblems[0]}
                  </ProblemNote>
                ) : (
                  <p className="col-span-2 text-12 text-ink-2">
                    Each column drops by the drop, or each row steps across by the step. Use one, with the other at 0.
                  </p>
                )}
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <span id={sizeId} className="text-14 font-semibold">
              Tile size on fabric
            </span>
            <OptionGroup
              aria-labelledby={sizeId}
              aria-label="Tile width"
              options={sizes.map((size) => ({ value: String(size), label: `${formatCm(size)} cm`, disabled: locked }))}
              value={
                sizes.includes(Math.round(draft.tileWidthCm * 10) / 10) ? String(Math.round(draft.tileWidthCm * 10) / 10) : ""
              }
              onValueChange={(value) => onChange(withTileWidth(draft, Number(value)))}
            />
            <div className="grid grid-cols-2 gap-3 pt-1">
              <NumberField
                label="Width"
                unit="cm"
                value={draft.tileWidthCm}
                min={0.5}
                max={500}
                disabled={locked}
                onValue={(value) => set({ tileWidthCm: value })}
              />
              <NumberField
                label="Height"
                unit="cm"
                value={draft.tileHeightCm}
                min={0.5}
                max={500}
                disabled={locked}
                onValue={(value) => set({ tileHeightCm: value })}
              />
            </div>
            {sizeProblems.length > 0 ? (
              <ProblemNote size={12} role="alert">
                {sizeProblems[0]}
              </ProblemNote>
            ) : null}
          </div>

          <Slider
            label="Motif scale"
            value={draft.scale}
            display={`${Math.round(draft.scale)}%`}
            min={25}
            max={200}
            disabled={locked}
            onValue={(scale) => set({ scale })}
          />
        </>
      ) : null}
      {more ? (
        <>
          <Slider
            label="Rotation"
            value={draft.rotation}
            display={`${Math.round(draft.rotation)}°`}
            min={-180}
            max={180}
            disabled={locked}
            onValue={(rotation) => set({ rotation })}
          />
          <Slider
            label="Spacing"
            value={draft.spacing}
            display={`${Math.round(draft.spacing)}%`}
            min={0}
            max={60}
            disabled={locked}
            onValue={(spacing) => set({ spacing })}
          />

          <div className="grid grid-cols-2 gap-3">
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className="text-13 text-ink-2">Fabric width</span>
              <Select
                value={String(draft.fabricWidthCm)}
                disabled={locked}
                onChange={(event) => set({ fabricWidthCm: Number(event.target.value) })}
              >
                {FABRIC_WIDTHS.map((width) => (
                  <option key={width.id} value={String(width.cm)}>
                    {width.label}
                  </option>
                ))}
                {standard ? null : <option value={String(draft.fabricWidthCm)}>{fabricWidthLabel(draft.fabricWidthCm)}</option>}
              </Select>
            </label>
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className="text-13 text-ink-2">Resolution</span>
              <Select value={String(draft.dpi)} disabled={locked} onChange={(event) => set({ dpi: Number(event.target.value) })}>
                {DPI_CHOICES.map((dpi) => (
                  <option key={dpi} value={String(dpi)}>
                    {dpi} DPI
                  </option>
                ))}
                {(DPI_CHOICES as readonly number[]).includes(draft.dpi) ? null : (
                  <option value={String(draft.dpi)}>{draft.dpi} DPI</option>
                )}
              </Select>
            </label>
            <p className="col-span-2 font-mono text-12 text-ink-2">
              Tile file {pixels.widthPx} x {pixels.heightPx} px at {draft.dpi} DPI
            </p>
          </div>
        </>
      ) : null}
    </div>
  );
}

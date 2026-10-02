"use client";

import { useId } from "react";
import { Select } from "@/components/ui/Field";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { cx } from "@/lib/cx";
import { FABRIC_WIDTHS, fabricWidthLabel, formatCm, REPEAT_LAYOUTS, type RepeatLayout } from "@/lib/repeat";
import { NumberField } from "../repeat/NumberField";
import type { RasterFormat } from "./encode/raster";
import { ProblemNote } from "./ProblemNote";
import { fabricExport, withFabricWidth, type FabricSettings } from "./settings";

// A fabric sample's settings in Print Studio (docs/BRANCH_AI_PLAN.md §6.1, the controls the
// mockup leaves to the check): the tile's real size, how it repeats (fixed for a Repeat Maker
// tile, which knows its layout), the fabric width, the DPI, PNG or TIFF, and digital or
// screen printing (with the screens to hand, for the color count).

const DPI_CHOICES = [150, 300, 600];
const FILE_TYPES: { value: RasterFormat; label: string }[] = [
  { value: "png", label: "PNG" },
  { value: "tiff", label: "TIFF" },
];
const METHODS: { value: FabricSettings["method"]; label: string }[] = [
  { value: "digital", label: "Digital" },
  { value: "screen", label: "Screen" },
];

export interface FabricSettingsFormProps {
  settings: FabricSettings;
  onChange: (settings: FabricSettings) => void;
  /** The Repeat Maker repeat the file is the tile of, when it is one. */
  fromRepeat: string | null;
  /** "TIFF over 50 MB" and the like, under the file type. */
  formatNote: string | null;
  disabled?: boolean;
  className?: string;
}

export function FabricSettingsForm({
  settings,
  onChange,
  fromRepeat,
  formatNote,
  disabled = false,
  className,
}: FabricSettingsFormProps) {
  const typeId = useId();
  const methodId = useId();
  const set = (patch: Partial<FabricSettings>) => onChange({ ...settings, ...patch });
  const file = fabricExport(settings);
  const standard = FABRIC_WIDTHS.some((width) => Math.abs(width.cm - settings.fabricWidthCm) <= 0.5);

  return (
    <div className={cx("flex flex-col gap-3.5", className)}>
      {/* The width has the row, so a value like 37.3 or 112.5 shows whole in the 220px
          column; the height follows the file's shape and is said under it. */}
      <NumberField
        label="Tile width"
        unit="cm"
        value={settings.tileWidthCm}
        min={0.5}
        max={500}
        disabled={disabled}
        hint={`Height ${formatCm(settings.tileHeightCm)} cm, from the file's shape`}
        onValue={(value) => onChange(withFabricWidth(settings, value))}
      />
      {fromRepeat ? (
        <p className="text-13 text-ink-2">
          Its repeat is set in the Repeat Maker: {fromRepeat}.
        </p>
      ) : (
        <label className="flex flex-col gap-1.5">
          <span className="text-13 text-ink-2">How it repeats</span>
          <Select
            value={settings.layout}
            disabled={disabled}
            onChange={(event) => {
              const layout = event.target.value as RepeatLayout;
              set({ layout, offsetXPct: layout === "brick" ? 50 : 0, offsetYPct: layout === "half_drop" ? 50 : 0 });
            }}
          >
            {REPEAT_LAYOUTS.filter((option) => option.id !== "custom").map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </Select>
        </label>
      )}
      {/* One over the other: side by side, the 220px column cuts "44 inch, 112 cm" and "300 DPI" short. */}
      <div className="flex flex-col gap-3.5">
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="text-13 text-ink-2">Fabric width</span>
          <Select
            value={String(settings.fabricWidthCm)}
            disabled={disabled}
            onChange={(event) => set({ fabricWidthCm: Number(event.target.value) })}
          >
            {FABRIC_WIDTHS.map((width) => (
              <option key={width.id} value={String(width.cm)}>
                {width.label}
              </option>
            ))}
            {standard ? null : <option value={String(settings.fabricWidthCm)}>{fabricWidthLabel(settings.fabricWidthCm)}</option>}
          </Select>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="text-13 text-ink-2">Resolution</span>
          <Select value={String(settings.dpi)} disabled={disabled} onChange={(event) => set({ dpi: Number(event.target.value) })}>
            {DPI_CHOICES.map((dpi) => (
              <option key={dpi} value={String(dpi)}>
                {dpi} DPI
              </option>
            ))}
            {DPI_CHOICES.includes(settings.dpi) ? null : <option value={String(settings.dpi)}>{settings.dpi} DPI</option>}
          </Select>
        </label>
      </div>
      <div className="flex flex-col gap-2">
        <span id={typeId} className="text-13 text-ink-2">
          File type
        </span>
        <OptionGroup
          aria-labelledby={typeId}
          aria-label="File type"
          options={FILE_TYPES.map((option) => ({ ...option, disabled }))}
          value={settings.format}
          onValueChange={(format) => set({ format })}
        />
        <p className="font-mono text-12 text-ink-2">
          {file.block ? `A straight block of tiles, ${formatCm(file.widthCm)} x ${formatCm(file.heightCm)} cm, ` : ""}
          {file.widthPx} x {file.heightPx} px
        </p>
        {formatNote ? <ProblemNote size={12}>{formatNote}</ProblemNote> : null}
      </div>
      <div className="flex flex-col gap-2">
        <span id={methodId} className="text-13 text-ink-2">
          Printed by
        </span>
        <OptionGroup
          aria-labelledby={methodId}
          aria-label="Printed by"
          options={METHODS.map((option) => ({ ...option, disabled }))}
          value={settings.method}
          onValueChange={(method) => set({ method })}
        />
        {settings.method === "screen" ? (
          <NumberField
            label="Screens you can use"
            unit="screens"
            value={settings.screens}
            min={1}
            max={24}
            step={1}
            disabled={disabled}
            onValue={(screens) => set({ screens: Math.max(1, Math.round(screens)) })}
            className="max-w-[200px]"
          />
        ) : null}
      </div>
    </div>
  );
}

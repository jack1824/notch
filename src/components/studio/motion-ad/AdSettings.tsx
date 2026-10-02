"use client";

import { useId } from "react";
import type { MotionLength } from "@/components/motion/MotionPreview";
import { CAMERA_MOVES } from "@/components/motion/moves";
import { Checkbox, Field, Range, TextInput } from "@/components/ui/Field";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { cx } from "@/lib/cx";
import { AD_TEXT_MAX, FORMAT_OPTIONS, LENGTH_OPTIONS, type AdSettingsState } from "./settings";

// The motion ad's settings (MotionAd.dc.html:60-90): camera move, depth strength, text on
// the ad, length, format and the Notch credit, in the mockup's order and 18px apart. The
// right pane holds them from lg up; below lg they open in a sheet. "Render video" is not
// part of them: each place puts it where it belongs. While a video records they are
// locked (a disabled fieldset), so the video is made with the settings it started with.

export interface AdSettingsProps {
  settings: AdSettingsState;
  onChange: (patch: Partial<AdSettingsState>) => void;
  /** While the video records, nothing can change. */
  locked?: boolean;
  className?: string;
}

export function AdSettings({ settings, onChange, locked = false, className }: AdSettingsProps) {
  const moveId = useId();
  const lengthId = useId();
  const formatId = useId();

  return (
    <fieldset
      disabled={locked}
      aria-label={locked ? "Settings, locked while the video renders" : undefined}
      className={cx("m-0 flex min-w-0 flex-col gap-4.5 border-0 p-0", className)}
    >
      <div className="flex flex-col gap-2">
        <span id={moveId} className="text-14 font-semibold">
          Camera move
        </span>
        <OptionGroup
          layout="grid"
          options={CAMERA_MOVES}
          value={settings.move}
          onValueChange={(move) => onChange({ move })}
          aria-label="Camera move"
          aria-labelledby={moveId}
        />
      </div>

      <Field label="Depth strength" labelStyle="strong">
        <Range
          min={0}
          max={100}
          step={1}
          value={settings.depth}
          onChange={(event) => onChange({ depth: Number(event.target.value) })}
          aria-valuetext={`${settings.depth} percent`}
        />
      </Field>

      <Field label="Text on the ad" labelStyle="strong">
        <TextInput
          value={settings.text}
          maxLength={AD_TEXT_MAX}
          autoComplete="off"
          onChange={(event) => onChange({ text: event.target.value })}
        />
      </Field>

      <div className="flex flex-col gap-2">
        <span id={lengthId} className="text-14 font-semibold">
          Length
        </span>
        <OptionGroup
          options={LENGTH_OPTIONS}
          value={`${settings.length}`}
          onValueChange={(length) => onChange({ length: Number(length) as MotionLength })}
          aria-label="Length"
          aria-labelledby={lengthId}
        />
      </div>

      <div className="flex flex-col gap-2">
        <span id={formatId} className="text-14 font-semibold">
          Format
        </span>
        <OptionGroup
          options={FORMAT_OPTIONS}
          value={settings.format}
          onValueChange={(format) => onChange({ format })}
          aria-label="Format"
          aria-labelledby={formatId}
        />
      </div>

      <Checkbox tone="indigo" checked={settings.credit} onChange={(event) => onChange({ credit: event.target.checked })}>
        Add a small Notch credit
      </Checkbox>
    </fieldset>
  );
}

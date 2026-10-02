"use client";

import { useId } from "react";
import { Checkbox } from "@/components/ui/Field";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { cx } from "@/lib/cx";
import { formatPageSize, type Orientation } from "@/lib/print";
import { PAPER_LAYOUTS, type PaperLayoutId, type SheetLayout } from "./paper-layout";
import type { PaperSettings } from "./settings";

// A paper print's settings in Print Studio: the layout on the sheet (./paper-layout.ts), the
// orientation, the bleed (the bleed check's one-click fix sets it too) and the caption line
// under a picture with margins. The page's size with bleed is said in mono under them.

const ORIENTATIONS: { value: Orientation; label: string }[] = [
  { value: "landscape", label: "Landscape" },
  { value: "portrait", label: "Portrait" },
];
const BLEEDS = [
  { value: "0", label: "None" },
  { value: "3", label: "3 mm" },
];

export interface PaperSettingsFormProps {
  settings: PaperSettings;
  onChange: (settings: PaperSettings) => void;
  layout: SheetLayout;
  disabled?: boolean;
  className?: string;
}

export function PaperSettingsForm({ settings, onChange, layout, disabled = false, className }: PaperSettingsFormProps) {
  const layoutId = useId();
  const orientationId = useId();
  const bleedId = useId();
  const set = (patch: Partial<PaperSettings>) => onChange({ ...settings, ...patch });
  return (
    <div className={cx("flex flex-col gap-3.5", className)}>
      <div className="flex flex-col gap-2">
        <span id={layoutId} className="text-13 text-ink-2">
          On the sheet
        </span>
        <OptionGroup
          aria-labelledby={layoutId}
          aria-label="On the sheet"
          options={PAPER_LAYOUTS.map((option) => ({ value: option.id, label: option.label, disabled }))}
          value={settings.layout}
          onValueChange={(value: PaperLayoutId) => set({ layout: value })}
        />
      </div>
      <div className="flex flex-col gap-2">
        <span id={orientationId} className="text-13 text-ink-2">
          Orientation
        </span>
        <OptionGroup
          aria-labelledby={orientationId}
          aria-label="Orientation"
          options={ORIENTATIONS.map((option) => ({ ...option, disabled }))}
          value={settings.orientation}
          onValueChange={(orientation) => set({ orientation })}
        />
      </div>
      <div className="flex flex-col gap-2">
        <span id={bleedId} className="text-13 text-ink-2">
          Bleed
        </span>
        <OptionGroup
          aria-labelledby={bleedId}
          aria-label="Bleed"
          options={BLEEDS.map((option) => ({ ...option, disabled }))}
          value={String(settings.bleedMm)}
          onValueChange={(value) => set({ bleedMm: Number(value) })}
        />
        <p className="font-mono text-12 text-ink-2">Page {formatPageSize(layout.page)}</p>
      </div>
      {settings.layout === "margins" ? (
        <Checkbox checked={settings.caption} disabled={disabled} onChange={(event) => set({ caption: event.target.checked })}>
          Caption under the picture
        </Checkbox>
      ) : null}
    </div>
  );
}

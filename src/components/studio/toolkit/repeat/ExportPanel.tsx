"use client";

import { CircleAlert, Download, Save } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { Tape } from "@/components/ui/Tape";
import { cx } from "@/lib/cx";
import type { RasterFormat } from "../print/encode/raster";
import { ProblemNote } from "../print/ProblemNote";
import { NumberField } from "./NumberField";

// The Repeat Maker's export (docs/SCREENS.md §15: "PNG and TIFF at the chosen DPI ... and a
// 'tile only' file for printers. Saves a repeats row and an item on the project"): save the
// repeat to the project, download the repeat tile (as a block that repeats straight when the
// layout drops or steps, so any printer can set it) or a length of fabric at real size. The
// files are made in the browser, band by band, with the measuring tape showing how far along
// it is (real progress, the tape's job); a file the browser cannot make at that size says so
// before it starts.

export type ExportJob = { phase: "idle" } | { phase: "working"; what: "save" | "tile" | "length"; done: number };

export interface ExportPanelProps {
  /** Why nothing can be saved or exported yet, or null. */
  blocked: string | null;
  /** Why files cannot be downloaded (errors in the print check), or null. */
  downloadBlocked: string | null;
  format: RasterFormat;
  onFormat: (format: RasterFormat) => void;
  /** "2 x 1 block, 56 x 28 cm, 6614 x 3308 px": what "Download tile" makes. */
  tileInfo: string;
  lengthM: number;
  onLength: (metres: number) => void;
  /** "13228 x 11811 px", or why the length is too large to make here. */
  lengthInfo: { text: string; tooLarge: boolean };
  job: ExportJob;
  /** "Saved", "Changes not saved yet", or why the last save failed. */
  saveStatus: { text: string; tone: "quiet" | "error" };
  onSave: () => void;
  onDownloadTile: () => void;
  onDownloadLength: () => void;
  onStop: () => void;
  className?: string;
}

const FORMATS: { value: RasterFormat; label: string }[] = [
  { value: "png", label: "PNG" },
  { value: "tiff", label: "TIFF" },
];

const WORKING: Record<"save" | "tile" | "length", string> = {
  save: "Saving the repeat",
  tile: "Making the tile",
  length: "Making the fabric length",
};

export function ExportPanel({
  blocked,
  downloadBlocked,
  format,
  onFormat,
  tileInfo,
  lengthM,
  onLength,
  lengthInfo,
  job,
  saveStatus,
  onSave,
  onDownloadTile,
  onDownloadLength,
  onStop,
  className,
}: ExportPanelProps) {
  const formatId = useId();
  const reasonId = useId();
  const working = job.phase === "working";
  const reason = blocked ?? downloadBlocked;

  return (
    <section aria-labelledby={`${formatId}-heading`} className={cx("flex flex-col gap-3", className)}>
      <h2 id={`${formatId}-heading`} className="text-16 font-semibold">
        Export
      </h2>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          icon={Save}
          aria-disabled={blocked !== null || working || undefined}
          aria-describedby={blocked ? reasonId : undefined}
          onClick={onSave}
        >
          Save repeat
        </Button>
        <p
          aria-live="polite"
          className={cx("flex items-start gap-1.5 text-13", saveStatus.tone === "error" ? "text-ink" : "text-ink-2")}
        >
          {saveStatus.tone === "error" ? <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="mt-px shrink-0" /> : null}
          {saveStatus.text}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <span id={formatId} className="text-13 text-ink-2">
          File type
        </span>
        <OptionGroup
          aria-labelledby={formatId}
          aria-label="File type"
          options={FORMATS}
          value={format}
          onValueChange={onFormat}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Button
          variant="quiet"
          size="sm"
          icon={Download}
          aria-disabled={reason !== null || working || undefined}
          aria-describedby={reason ? reasonId : undefined}
          onClick={onDownloadTile}
          className="self-start"
        >
          Download tile
        </Button>
        <p className="font-mono text-12 text-ink-2">{tileInfo}</p>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-end gap-3">
          <NumberField
            label="Fabric length"
            unit="m"
            value={lengthM}
            min={0.1}
            max={10}
            step={0.1}
            disabled={working}
            onValue={onLength}
            className="w-[132px]"
          />
          <Button
            variant="quiet"
            size="sm"
            icon={Download}
            aria-disabled={reason !== null || working || lengthInfo.tooLarge || undefined}
            aria-describedby={reason ? reasonId : undefined}
            onClick={onDownloadLength}
            className="mb-0.5"
          >
            Download length
          </Button>
        </div>
        {lengthInfo.tooLarge ? (
          <ProblemNote size={12}>{lengthInfo.text}</ProblemNote>
        ) : (
          <p className="font-mono text-12 text-ink-2">{lengthInfo.text}</p>
        )}
      </div>

      {working ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-13">{WORKING[job.what]}</span>
            <span className="font-mono text-12 text-ink-2">{Math.round(job.done * 100)}%</span>
          </div>
          <Tape value={job.done} label={WORKING[job.what]} />
          <Button variant="quiet" size="sm" onClick={onStop} className="self-start">
            Stop
          </Button>
        </div>
      ) : null}
      {reason ? (
        <p id={reasonId} className="text-13 text-ink-2">
          {reason}
        </p>
      ) : null}
    </section>
  );
}

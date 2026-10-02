"use client";

import { Download } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Field";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Sheet } from "@/components/ui/Sheet";
import type { ColorwayVariant } from "@/lib/colorway";
import { summarizeChecks } from "@/lib/preflight";
import { CheckList } from "./CheckList";
import { distinctColors } from "./ColorwayCard";
import { PictureCanvas } from "./PictureCanvas";
import { drawSheet, loadSheetFonts, type SheetContent } from "./sheet-draw";
import { fileChecks, SHEET_DPI, SHEET_MAX_COLORWAYS, sheetChecks, sheetLayout } from "./sheet-layout";

// Export (docs/SCREENS.md §16: "Export a colorway sheet (A3, color names and hex) and single
// files"): the A3 sheet of the colorways on the grid, or the selected colorway on its own,
// both PNG. The print check shows before the file is made (§26): the paper checks for the
// sheet, the format and color mode for a single file. Errors would block the download; these
// checks warn at most.

export type ExportTab = "sheet" | "single";

const TABS: readonly { value: ExportTab; label: string }[] = [
  { value: "sheet", label: "Colorway sheet (A3)" },
  { value: "single", label: "This colorway" },
];

export interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tab: ExportTab;
  onTabChange: (tab: ExportTab) => void;
  variants: readonly ColorwayVariant[];
  selected: ColorwayVariant | null;
  /** Each card's recolor at working size, for the previews. */
  pictureOf: (variant: ColorwayVariant) => HTMLCanvasElement | null;
  /** The print at export size, once drawn; null while it is drawn. */
  fullSize: { width: number; height: number } | null;
  /** The sheet's words: the print, the project, the student and the facts line. */
  content: Omit<SheetContent, "colorways">;
  /** Makes and downloads the sheet with these colorways. */
  onDownloadSheet: (variants: ColorwayVariant[]) => Promise<void>;
  /** Makes and downloads one colorway at full size. */
  onDownloadSingle: (variant: ColorwayVariant) => Promise<void>;
}

const PREVIEW_PX_PER_MM = 1.2;

export function ExportDialog({
  open,
  onOpenChange,
  tab,
  onTabChange,
  variants,
  selected,
  pictureOf,
  fullSize,
  content,
  onDownloadSheet,
  onDownloadSingle,
}: ExportDialogProps) {
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const listId = useId();

  // The grid's colorways in order, less the ones taken off, twelve at most.
  const onSheet = useMemo(
    () => variants.filter((variant) => !excluded.has(variant.key)).slice(0, SHEET_MAX_COLORWAYS),
    [variants, excluded],
  );
  const colorCount = variants[0]?.targets.length ?? 1;
  const layout = useMemo(
    () => sheetLayout(onSheet.length, Math.max(1, ...onSheet.map((variant) => distinctColors(variant.targets).length))),
    [onSheet],
  );
  const checks = useMemo(
    () =>
      fullSize
        ? sheetChecks(
            layout,
            onSheet.map((variant) => ({
              label: variant.name,
              widthPx: fullSize.width,
              heightPx: fullSize.height,
            })),
          )
        : [],
    [layout, onSheet, fullSize],
  );
  const sheetBlocked = onSheet.length === 0 || !fullSize || summarizeChecks(checks).blocksExport;

  useEffect(() => {
    if (!open || tab !== "sheet") return;
    let current = true;
    void loadSheetFonts().then(() => {
      const canvas = previewRef.current;
      if (!current || !canvas || onSheet.length === 0) return;
      const colorways = onSheet.flatMap((variant) => {
        const picture = pictureOf(variant);
        return picture
          ? [
              {
                name: variant.name,
                picture,
                colors: distinctColors(variant.targets),
              },
            ]
          : [];
      });
      drawSheet(canvas, layout, { ...content, colorways }, PREVIEW_PX_PER_MM * Math.min(2, window.devicePixelRatio || 1));
    });
    return () => {
      current = false;
    };
  }, [open, tab, onSheet, layout, content, pictureOf]);

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  }

  function toggle(key: string) {
    setExcluded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const singlePicture = selected ? pictureOf(selected) : null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange} size="md" title="Export">
      <SegmentedControl
        aria-label="What to export"
        options={TABS}
        value={tab}
        onValueChange={onTabChange}
        size="sm"
        className="shrink-0 self-start"
      />

      {tab === "sheet" ? (
        <div className="flex shrink-0 flex-col gap-4">
          <p className="text-14 text-ink-2">
            An A3 landscape sheet of {onSheet.length === 1 ? "this colorway" : `these ${onSheet.length} colorways`}, each with its
            color names and hex codes, as a {SHEET_DPI} DPI PNG.
          </p>
          <div className="border border-line bg-board p-3">
            {onSheet.length > 0 ? (
              <canvas
                ref={previewRef}
                role="img"
                aria-label={`Preview of the colorway sheet: ${onSheet.map((variant) => variant.name).join(", ")}`}
                className="block h-auto w-full shadow-preview"
              />
            ) : (
              <p className="py-10 text-center text-14 text-ink-2">Choose at least one colorway for the sheet.</p>
            )}
          </div>
          <fieldset className="flex flex-col gap-1">
            <legend className="pb-1.5 text-14 font-semibold text-ink">On the sheet</legend>
            <p id={listId} className="pb-1 text-13 text-ink-2">
              Up to {SHEET_MAX_COLORWAYS} colorways, in the grid&apos;s order. {colorCount} colors each.
            </p>
            <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
              {variants.map((variant) => {
                const on = onSheet.includes(variant);
                return (
                  <Checkbox
                    key={variant.key}
                    checked={on}
                    disabled={!on && onSheet.length >= SHEET_MAX_COLORWAYS}
                    onChange={() => toggle(variant.key)}
                    aria-describedby={listId}
                  >
                    {variant.name}
                  </Checkbox>
                );
              })}
            </div>
          </fieldset>
          {fullSize ? (
            <CheckList checks={checks} label="Print check for the colorway sheet" />
          ) : (
            <p className="text-13 text-ink-2" aria-live="polite">
              Reading the print at full size.
            </p>
          )}
          <Button
            variant="primary"
            size="md"
            icon={Download}
            className="self-start"
            aria-disabled={sheetBlocked || busy || undefined}
            onClick={sheetBlocked || busy ? undefined : () => void run(() => onDownloadSheet(onSheet))}
          >
            {busy ? "Making the sheet" : "Download the sheet (PNG)"}
          </Button>
        </div>
      ) : (
        <div className="flex shrink-0 flex-col gap-4">
          {selected ? (
            <>
              <p className="text-14 text-ink-2">
                {selected.name}, the whole print recolored, as a PNG at the print&apos;s full size
                {fullSize ? (
                  <>
                    {" "}
                    (<span className="font-mono text-13">{`${fullSize.width} x ${fullSize.height} px`}</span>)
                  </>
                ) : null}
                .
              </p>
              <div className="h-56 border border-line bg-paper-2">
                <PictureCanvas picture={singlePicture} />
              </div>
              <CheckList checks={fileChecks()} label={`Print check for ${selected.name}`} />
              <p className="text-13 text-ink-2">To check it for fabric printing, open it in Print Studio after you save it.</p>
              <Button
                variant="primary"
                size="md"
                icon={Download}
                className="self-start"
                aria-disabled={busy || !fullSize || undefined}
                onClick={busy || !fullSize ? undefined : () => void run(() => onDownloadSingle(selected))}
              >
                {busy ? "Making the file" : `Download ${selected.name} (PNG)`}
              </Button>
            </>
          ) : (
            <p className="text-14 text-ink-2">Pick a colorway in the grid first.</p>
          )}
        </div>
      )}
    </Sheet>
  );
}

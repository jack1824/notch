"use client";

import { Download, Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { uploadImage } from "@/app/studio/actions";
import { recordPrintSend } from "@/app/studio/tools/print-studio/actions";
import { ProjectSwitcher } from "@/components/studio/ProjectSwitcher";
import { Button } from "@/components/ui/Button";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import { Tape } from "@/components/ui/Tape";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { PrintFileOption, PrintStudioView } from "@/lib/data/print";
import { MAX_EXPORT_BYTES } from "@/lib/files";
import { appendImageFacts, readImage } from "@/lib/image-prep";
import { checkEdges, type EdgeCheckResult } from "@/lib/repeat";
import {
  fabricPreflight,
  normalizeFileType,
  paperPreflight,
  summarizeChecks,
  type CheckFix,
  type PreflightCheck,
} from "@/lib/preflight";
import { checkSetFor, partnerTypeFor, prepareHandoff, presetById, type PresetId } from "@/lib/print";
import { imageProblem, settle } from "@/lib/saving";
import { pixelGeometry } from "../repeat/tile";
import { CheckList } from "./CheckList";
import { RASTER_TYPES } from "./encode/raster";
import { tiffSize } from "./encode/tiff";
import { storeExport } from "./export-client";
import { FabricPreview } from "./FabricPreview";
import { FabricSettingsForm } from "./FabricSettingsForm";
import { PaperPreview } from "./PaperPreview";
import { PaperSettingsForm } from "./PaperSettingsForm";
import { PartnerPanel } from "./PartnerPanel";
import { PicturePicker } from "./PicturePicker";
import { PresetList } from "./PresetList";
import { PrintFileBlock } from "./PrintFileBlock";
import { ProjectDocuments } from "./ProjectDocuments";
import { ProblemNote } from "./ProblemNote";
import { MAX_SWATCHES, sheetLayout, sheetPreflightInput, type SheetInput } from "./paper-layout";
import { downloadBlob, fileSizeLabel, makeRaster } from "./raster-client";
import { SendSheet } from "./SendSheet";
import {
  fabricDefaults,
  fabricExport,
  fabricGeometry,
  fabricHandoffSpec,
  NEW_DETAILS,
  paperDefaults,
  paperHandoffSpec,
  printFileName,
  withFabricWidth,
  type FabricSettings,
  type HandoffDetails,
  type PaperSettings,
} from "./settings";
import { useInkCount, usePrintSource } from "./usePrintSource";

// Print Studio (docs/SCREENS.md §26, docs/BRANCH_AI_PLAN.md §6, PrintStudio.dc.html): pick what
// you are printing and the file, see it as it will print, check it, export it and send it to
// a print partner with the specs filled in.
//
// The print check is the engine's (src/lib/preflight) on the real file: for a fabric sample,
// the seven fabric checks on its pixels (edges in its layout, resolution at its real size,
// fit on the fabric, the file type sent, color mode, inks for screen printing, one repeat
// per file); for paper, the four paper checks on the sheet exactly as the PDF lays it out
// (./paper-layout.ts). Errors block the export; warnings do not. A check the engine can fix
// in one click (a tile width that fits the fabric, 300 DPI, 3 mm bleed) offers its button.
//
// "Whole documents" (./ProjectDocuments.tsx) prints the project's PDF and its tech pack's
// PDF the same way, recorded with the project as their source.
//
// "Download" makes the file in the browser (a real-size PNG or TIFF band by band, or a PDF),
// saves it as a print export (./export-client.ts) and downloads it. "Send to a print partner"
// opens the handoff (./SendSheet.tsx): the file, then the prefilled message for WhatsApp or
// email; each send is recorded.
//
// From xl (1280) the mockup's three panes fill the viewport. Below xl the presets and the
// file sit over the preview; from lg the check keeps its column. Below lg everything stacks,
// with the print settings in a sheet.

const PRINT_STUDIO_HREF = "/studio/tools/print-studio";

interface Made {
  key: string;
  name: string;
  /** The print_exports row, when the store kept the file. */
  exportId: string | null;
}

export interface PrintStudioProps {
  view: PrintStudioView;
  className?: string;
}

export function PrintStudio({ view, className }: PrintStudioProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [preset, setPreset] = useState<PresetId>(view.initial.preset);
  const [added, setAdded] = useState<PrintFileOption[]>([]);
  const files = useMemo(
    () => [...added.filter((file) => !view.files.some((known) => known.id === file.id)), ...view.files],
    [added, view.files],
  );
  const [fileId, setFileId] = useState<string | null>(view.initial.itemId);
  const chosen = files.find((file) => file.id === fileId) ?? null;
  const [fabric, setFabric] = useState<FabricSettings | null>(() => (chosen ? fabricDefaults(chosen) : null));
  const [paper, setPaper] = useState<PaperSettings>(() => paperDefaults(view.initial.preset));
  const [details, setDetails] = useState<HandoffDetails>(NEW_DETAILS);
  const [partnerIds, setPartnerIds] = useState({
    textile: view.partners.textile[0]?.id ?? null,
    paper: view.partners.paper[0]?.id ?? null,
  });
  const [made, setMade] = useState<Made | null>(null);
  const [making, setMaking] = useState<{ done: number } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const abort = useRef<AbortController | null>(null);

  const medium = checkSetFor(preset);
  const sourceState = usePrintSource(chosen?.id ?? null, chosen?.src ?? null);
  const source = sourceState.phase === "ready" ? sourceState.source : null;
  const fabricSettings = fabric ?? (chosen ? fabricDefaults(chosen) : null);
  const inks = useInkCount(source, medium === "fabric" && fabricSettings?.method === "screen");
  const exported = fabricSettings ? fabricExport(fabricSettings) : null;

  // The edges in the file's own layout, read on the pixels the source hook kept.
  const edges = useMemo<EdgeCheckResult | null>(() => {
    if (medium !== "fabric" || !source?.pixels || !fabricSettings) return null;
    try {
      const geometry = pixelGeometry(fabricGeometry(fabricSettings), source.pixels.width, source.pixels.height);
      return checkEdges(source.pixels, { ...geometry, background: "#FFFFFF" });
    } catch {
      return null;
    }
    // Only the layout changes the edge check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [medium, source, fabricSettings?.layout, fabricSettings?.offsetXPct, fabricSettings?.offsetYPct]);

  const pictureWidth = source?.width ?? chosen?.width ?? 0;
  const pictureHeight = source?.height ?? chosen?.height ?? 0;
  const pictureLabel = chosen?.label ?? null;
  // What the sheet prints beside the picture. The color list names the picture's own colors
  // (a colorway's, else the picture's palette, else the project's); the board shows the
  // project's palette, else the picture's.
  const swatchesSheet = medium === "paper" && paper.layout === "swatches";
  const sheetPalette = useMemo(() => {
    const own = chosen?.colorwayPalette ?? (chosen && chosen.palette.length > 0 ? chosen.palette : null);
    const project = view.board.palette.length > 0 ? view.board.palette : null;
    return (swatchesSheet ? (own ?? project) : (project ?? own)) ?? [];
  }, [chosen, view.board.palette, swatchesSheet]);
  const sheetCaption = swatchesSheet
    ? [view.studentName, sheetPalette.length === 0 ? null : chosen?.colorwayPalette ? "Colorway" : "Palette"]
        .filter(Boolean)
        .join("  |  ")
    : paper.layout === "board"
      ? view.board.label
      : view.board.caption;
  const swatchCount = swatchesSheet ? Math.max(1, Math.min(MAX_SWATCHES, sheetPalette.length)) : undefined;
  const sheetInput = useMemo<SheetInput | null>(
    () =>
      medium === "paper"
        ? {
            preset,
            orientation: paper.orientation,
            layout: paper.layout,
            bleedMm: paper.bleedMm,
            picture: pictureLabel !== null ? { widthPx: pictureWidth, heightPx: pictureHeight, label: pictureLabel } : null,
            caption: paper.caption,
            swatches: swatchCount,
          }
        : null,
    [medium, preset, paper, pictureWidth, pictureHeight, pictureLabel, swatchCount],
  );
  const layout = useMemo(() => (sheetInput ? sheetLayout(sheetInput) : null), [sheetInput]);

  const checks: PreflightCheck[] = useMemo(() => {
    if (!chosen) return [];
    if (medium === "paper" && sheetInput && layout) return paperPreflight(sheetPreflightInput(sheetInput, layout));
    if (!fabricSettings || sourceState.phase === "loading") return [];
    const width = source?.width ?? chosen.width;
    const height = source?.height ?? chosen.height;
    return fabricPreflight({
      tileWidthCm: fabricSettings.tileWidthCm,
      tileHeightCm: fabricSettings.tileHeightCm,
      edges,
      source: {
        kind: "raster",
        role: "file",
        widthPx: width,
        heightPx: height,
        printWidthCm: fabricSettings.tileWidthCm,
        printHeightCm: fabricSettings.tileHeightCm,
      },
      exportDpi: fabricSettings.dpi,
      fabricWidthCm: fabricSettings.fabricWidthCm,
      fileType: fabricSettings.format,
      colorMode: "rgb",
      printMethod: fabricSettings.method,
      colorCount: inks?.count ?? null,
      screens: fabricSettings.screens,
      geometry: fabricGeometry(fabricSettings),
      fromRepeatMaker: chosen.repeat !== null,
      tileFile: source?.facts ?? null,
    });
  }, [chosen, medium, sheetInput, layout, fabricSettings, sourceState.phase, source, edges, inks]);
  const summary = summarizeChecks(checks);

  const tiffTooLarge =
    medium === "fabric" &&
    fabricSettings?.format === "tiff" &&
    exported !== null &&
    tiffSize(exported.widthPx, exported.heightPx) > MAX_EXPORT_BYTES;
  const blocked = !chosen
    ? "Choose the file you want to print."
    : sourceState.phase === "loading"
      ? "Opening the file."
      : sourceState.phase === "error"
        ? sourceState.message
        : summary.blocksExport
          ? `Fix the ${summary.errors === 1 ? "error" : "errors"} in the print check before you export.`
          : tiffTooLarge
            ? "At this size a TIFF is over the 50 MB Notch keeps. Choose PNG, or a lower DPI."
            : null;
  const extension = medium === "paper" ? "pdf" : RASTER_TYPES[fabricSettings?.format ?? "png"].extension;
  const downloadLabel = `Download ${medium === "paper" ? "PDF" : RASTER_TYPES[fabricSettings?.format ?? "png"].label}`;
  const fileKey = JSON.stringify([preset, chosen?.id ?? null, medium === "fabric" ? fabricSettings : paper]);
  const current = made !== null && made.key === fileKey ? made : null;

  // The handoff.
  const partnerType = partnerTypeFor(preset);
  const partners = view.partners[partnerType];
  const partner = partners.find((candidate) => candidate.id === partnerIds[partnerType]) ?? partners[0] ?? null;
  // Before a file is chosen, the fabric message keeps its tile size as a placeholder.
  const handoffFabric = fabricSettings ?? {
    ...fabricDefaults({ width: 0, height: 0, repeat: null }),
    tileWidthCm: 0,
    tileHeightCm: 0,
  };
  const spec =
    medium === "fabric"
      ? fabricHandoffSpec(handoffFabric, details, view.studentName, inks?.count ?? null)
      : paperHandoffSpec(preset, paper, details, view.studentName);
  const bundle = prepareHandoff(spec, partner);

  function choosePreset(next: PresetId) {
    setPreset(next);
    if (checkSetFor(next) === "paper") setPaper(paperDefaults(next));
  }

  function chooseFile(file: PrintFileOption) {
    setFileId(file.id);
    setFabric(fabricDefaults(file));
  }

  async function uploadFile(file: File) {
    const problem = imageProblem(file);
    if (problem) {
      toast({ title: problem });
      return;
    }
    setUploading(true);
    const form = new FormData();
    form.set("file", file);
    if (view.project) form.set("projectId", view.project.id);
    const facts = await readImage(file);
    appendImageFacts(form, facts);
    const result = await settle(uploadImage(form));
    setUploading(false);
    if (!result.ok) {
      toast({ title: result.error });
      return;
    }
    const saved = result.value;
    const option: PrintFileOption = {
      id: saved.id,
      kind: "image",
      label: file.name.replace(/\.[a-z0-9]+$/i, ""),
      src: saved.imageSrc,
      color: saved.palette[0]?.hex ?? "#E6E8E1",
      palette: saved.palette,
      alt: null,
      width: saved.width,
      height: saved.height,
      inProject: view.project !== null,
      stage: null,
      repeat: null,
      colorwayPalette: null,
      fileType: normalizeFileType(file.type),
    };
    setAdded((list) => [option, ...list]);
    chooseFile(option);
    router.refresh();
  }

  function applyFix(fix: CheckFix) {
    if (fix.id === "add_bleed") setPaper((current) => ({ ...current, bleedMm: fix.value ?? 3 }));
    else if (!fabricSettings) return;
    else if (fix.id === "set_tile_width" && fix.value) setFabric(withFabricWidth(fabricSettings, fix.value));
    else if (fix.id === "export_at_dpi" && fix.value) setFabric({ ...fabricSettings, dpi: fix.value });
    else if (fix.id === "export_png") setFabric({ ...fabricSettings, format: "png" });
  }

  // Leaving the page stops a file being made, kept or downloaded (as in the Repeat Maker).
  useEffect(() => () => abort.current?.abort(), []);

  /** Makes the file, keeps it as a print export and downloads it; null when stopped or failed (said in a toast). */
  async function makeFile(): Promise<Made | null> {
    if (blocked || making || !chosen) return null;
    const key = fileKey;
    // A fabric sample is named by its file; a sheet by the project it shows.
    const name = printFileName(
      preset,
      medium === "paper" && view.board.title ? view.board.title : chosen.label,
      extension,
      medium === "fabric" ? (exported ?? undefined) : undefined,
      fabricSettings?.dpi,
    );
    const controller = new AbortController();
    const { signal } = controller;
    abort.current = controller;
    setMaking({ done: 0 });
    try {
      const blob = await makeBlob(signal);
      // Stopped, or the student left the page: nothing is kept or downloaded.
      if (!blob || signal.aborted) return null;
      setMaking({ done: 0.9 });
      const stored = await storeExport(
        blob,
        name,
        { projectId: view.project?.id ?? null, preset, sourceItemId: chosen.id, preflight: checks },
        signal,
      );
      if (signal.aborted) return null;
      downloadBlob(blob, name);
      const result: Made = { key, name, exportId: stored.ok ? stored.value.id : null };
      setMade(result);
      toast(
        stored.ok
          ? { title: `Downloaded ${name}`, description: `${fileSizeLabel(blob.size)}. Saved to your print exports.` }
          : {
              title: `Downloaded ${name}`,
              description: `${stored.error} Notch did not keep a copy, so a send will not be recorded.`,
            },
      );
      return result;
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        toast({ title: "The file was not made. This device may not have the memory for it; try a lower DPI." });
      }
      return null;
    } finally {
      if (abort.current === controller) abort.current = null;
      setMaking(null);
    }
  }

  /** The print file itself: the real-size PNG or TIFF, or the sheet's PDF; null when it could not be made (said in a toast). */
  async function makeBlob(signal: AbortSignal): Promise<Blob | null> {
    if (!chosen) return null;
    if (medium === "fabric") {
      if (!source || !fabricSettings || !exported) return null;
      const geometry = pixelGeometry(fabricGeometry(fabricSettings), exported.tile.widthPx, exported.tile.heightPx);
      return makeRaster(
        {
          tile: { kind: "file", image: source.image },
          tileWidthPx: exported.tile.widthPx,
          tileHeightPx: exported.tile.heightPx,
          geometry,
          areaWidthPx: exported.widthPx,
          areaHeightPx: exported.heightPx,
          format: fabricSettings.format,
          dpi: fabricSettings.dpi,
          alpha: source.transparent && fabricSettings.format === "png",
        },
        { signal, onProgress: (done) => setMaking({ done: done * 0.85 }) },
      );
    }
    if (!layout) return null;
    setMaking({ done: 0.2 });
    const { makeSheetPdf } = await import("./sheet-pdf");
    const pdf = await makeSheetPdf({
      layout,
      picture: chosen.src
        ? { src: chosen.src, widthPx: source?.width ?? chosen.width, heightPx: source?.height ?? chosen.height }
        : null,
      title: view.board.title,
      caption: sheetCaption,
      palette: sheetPalette,
      documentTitle: `${presetById(preset).label}, ${view.board.title || chosen.label}`,
      author: view.studentName,
    });
    // A sheet without its picture is never kept, downloaded or sent.
    if (pdf.missingPicture) {
      if (!signal.aborted) toast({ title: "The picture could not be added to the PDF. Try again." });
      return null;
    }
    return pdf.blob;
  }

  function recordSend() {
    const exportId = current?.exportId;
    if (!exportId) return;
    void settle(recordPrintSend({ exportId, partnerId: partner?.id ?? null })).then((result) => {
      if (!result.ok) toast({ title: result.error });
    });
  }

  const status = uploading
    ? "Uploading the file to your Swatchbook."
    : sourceState.phase === "loading"
      ? "Opening the file."
      : sourceState.phase === "error"
        ? sourceState.message
        : null;
  const fileBlock = (
    <PrintFileBlock
      file={
        chosen
          ? {
              label: chosen.label,
              src: chosen.src,
              fileType: chosen.fileType,
              width: source?.width ?? chosen.width,
              height: source?.height ?? chosen.height,
              repeatLabel: chosen.repeat?.label ?? null,
            }
          : null
      }
      status={status}
      onChoose={() => setPickerOpen(true)}
      disabled={uploading || making !== null}
    />
  );
  const settingsForm =
    medium === "fabric" ? (
      fabricSettings ? (
        <FabricSettingsForm
          settings={fabricSettings}
          onChange={setFabric}
          fromRepeat={chosen?.repeat?.label ?? null}
          formatNote={tiffTooLarge ? "At this size a TIFF is over the 50 MB Notch keeps. Choose PNG, or a lower DPI." : null}
          disabled={making !== null}
        />
      ) : null
    ) : layout ? (
      <PaperSettingsForm settings={paper} onChange={setPaper} layout={layout} disabled={making !== null} />
    ) : null;
  const wholeProject =
    (preset === "a4_portfolio" || preset === "tech_pack") && view.project ? (
      <p className="text-13 text-ink-2">
        This prints one picture or page. The whole {preset === "tech_pack" ? "tech pack" : "project"} is under Whole documents.
      </p>
    ) : preset === "a4_portfolio" || preset === "tech_pack" ? (
      <p className="text-13 text-ink-2">
        This prints one picture or page. For the whole {preset === "tech_pack" ? "tech pack" : "project"}, export its PDF from the{" "}
        {preset === "tech_pack" && view.project ? (
          <Link
            className="text-indigo underline-offset-2 hover:underline"
            href={`/studio/tools/tech-pack/${encodeURIComponent(view.project.id)}`}
          >
            tech pack builder
          </Link>
        ) : (
          <Link
            className="text-indigo underline-offset-2 hover:underline"
            href={`/studio/tools/portfolio-generator${view.project ? `?project=${encodeURIComponent(view.project.id)}` : ""}`}
          >
            portfolio generator
          </Link>
        )}
        .
      </p>
    ) : null;

  const preview = !chosen ? (
    <div className="flex max-w-[380px] flex-col items-center gap-4 text-center">
      <p className="text-16 leading-normal text-ink-2">
        Choose the file you want to print, and check it here before it goes to the shop.
      </p>
      <Button variant="outline" size="md" onClick={() => setPickerOpen(true)}>
        Choose a file
      </Button>
    </div>
  ) : medium === "fabric" && fabricSettings ? (
    <FabricPreview
      image={source?.image ?? null}
      tileWidthCm={fabricSettings.tileWidthCm}
      tileHeightCm={fabricSettings.tileHeightCm}
      geometry={fabricGeometry(fabricSettings)}
      fabricWidthCm={fabricSettings.fabricWidthCm}
      lengthM={details.lengthM}
    />
  ) : layout ? (
    <PaperPreview
      layout={layout}
      picture={chosen.src ? { src: chosen.src, alt: chosen.alt ?? chosen.label } : null}
      title={view.board.title}
      caption={sheetCaption}
      palette={sheetPalette}
      bleedWarning={checks.some((check) => check.id === "bleed" && check.status === "warning")}
    />
  ) : null;

  const checkPanel = (headingId: string) => (
    <div className="flex flex-col gap-3">
      <CheckList
        headingId={headingId}
        checks={checks}
        onFix={applyFix}
        empty={<p className="text-13 text-ink-2">{chosen ? "Checking the file." : "The check runs once there is a file."}</p>}
      />
      {blocked && chosen && sourceState.phase === "ready" ? <ProblemNote>{blocked}</ProblemNote> : null}
      {making ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-13">Making the file</span>
            <span className="font-mono text-12 text-ink-2">{Math.round(making.done * 100)}%</span>
          </div>
          <Tape value={making.done} label="Making the file" />
          {medium === "fabric" ? (
            <Button variant="quiet" size="sm" onClick={() => abort.current?.abort()} className="self-start">
              Stop
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
  const partnerPanel = (
    <PartnerPanel
      partners={partners}
      city={view.partnerCity}
      note={view.partnerNote}
      value={partner?.id ?? null}
      onChange={(id) => setPartnerIds((current) => ({ ...current, [partnerType]: id }))}
      message={bundle.message}
      className="border-t border-line pt-3.5"
    />
  );

  return (
    <div className={cx("flex flex-col lg:h-dvh", className)}>
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 pt-5 pb-4 sm:px-5 lg:flex-nowrap lg:px-7 lg:pt-5.5">
        <div className="flex min-w-0 basis-full flex-col gap-1 sm:flex-1 sm:basis-auto">
          <p className="text-13 text-ink-2">Check it here, so the print shop doesn&rsquo;t send it back</p>
          <h1 className="font-serif text-40 leading-none">Print Studio</h1>
        </div>
        <Button
          variant="outline"
          size="md"
          icon={Download}
          aria-disabled={blocked !== null || making !== null || undefined}
          onClickCapture={() => {
            if (blocked && !making) toast({ title: blocked });
          }}
          onClick={() => void makeFile()}
        >
          {downloadLabel}
        </Button>
        <Button variant="primary" size="md" icon={Send} onClick={() => setSendOpen(true)}>
          Send to a print partner
        </Button>
      </header>

      <div className="flex flex-col lg:min-h-0 lg:flex-1 lg:flex-row">
        <div className="relative flex min-w-0 flex-col lg:min-h-0 lg:flex-1 lg:overflow-y-auto xl:flex-row">
          <aside
            aria-label="What you are printing"
            className="relative flex flex-col gap-5 border-b border-line px-4 py-4 sm:px-5 xl:w-[220px] [&>*]:shrink-0 xl:shrink-0 xl:overflow-y-auto xl:border-r xl:border-b-0 xl:p-[18px]"
          >
            {view.project ? <ProjectSwitcher projects={view.projects} value={view.project} basePath={PRINT_STUDIO_HREF} /> : null}
            <PresetList value={preset} onChange={choosePreset} disabled={making !== null} />
            {fileBlock}
            {view.project ? (
              <ProjectDocuments
                key={view.project.id}
                projectId={view.project.id}
                hasTechPack={view.documents?.techPack ?? false}
                studentName={view.studentName}
                partner={view.partners.paper.find((candidate) => candidate.id === partnerIds.paper) ?? view.partners.paper[0] ?? null}
                disabled={making !== null}
                className="border-t border-line pt-4"
              />
            ) : null}
            {chosen ? (
              <div className="hidden flex-col gap-3 xl:flex">
                <span className="text-14 font-semibold">Print settings</span>
                {settingsForm}
                {wholeProject}
              </div>
            ) : null}
          </aside>

          {/* Its own height below xl (the column scrolls); from xl it fills the middle, and a sheet
              taller than the space stays reachable from its top (safe centring). */}
          <div className="flex min-h-[420px] flex-none items-center-safe justify-center-safe bg-canvas px-4 py-8 pattern-dots sm:px-7 xl:flex-1 xl:overflow-y-auto">
            {preview}
          </div>

          {/* From lg to xl the settings follow the preview, so the print stays in sight. */}
          {chosen ? (
            <div className="hidden flex-col gap-3 border-t border-line px-5 py-5 lg:flex xl:hidden">
              <span className="text-14 font-semibold">Print settings</span>
              {settingsForm}
              {wholeProject}
            </div>
          ) : null}

          <div className="flex flex-col gap-6 px-4 pt-5 pb-8 sm:px-5 lg:hidden">
            <Sheet
              title="Print settings"
              trigger={
                <Button
                  variant="outline"
                  size="lg"
                  className="w-full sm:w-auto sm:self-start"
                  disabled={!chosen || making !== null}
                >
                  Edit print settings
                </Button>
              }
            >
              {settingsForm}
              {wholeProject}
              <SheetClose asChild>
                <Button variant="primary" size="lg" className="mt-2 w-full">
                  Done
                </Button>
              </SheetClose>
            </Sheet>
            {checkPanel("print-check-phone")}
            {partnerPanel}
          </div>
        </div>

        <aside
          aria-label="Check and send"
          className="relative hidden w-[340px] shrink-0 flex-col gap-3.5 overflow-y-auto border-l border-line bg-card p-5 lg:flex [&>*]:shrink-0"
        >
          {checkPanel("print-check")}
          {partnerPanel}
        </aside>
      </div>

      <PicturePicker
        title="Choose a file to print"
        description="Tap one of your pictures, or upload the file. An upload goes to your Swatchbook and this project."
        uploadLabel="Upload a file"
        emptyText="None of your pictures has a file yet. Upload the file you want to print."
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        pictures={files}
        value={fileId}
        projectName={view.project ? view.project.title.split(",")[0].trim() : null}
        onChoose={(picture) => {
          const file = files.find((candidate) => candidate.id === picture.id);
          if (file) chooseFile(file);
        }}
        onUpload={(file) => void uploadFile(file)}
        uploading={uploading}
      />
      <SendSheet
        open={sendOpen}
        onOpenChange={setSendOpen}
        medium={medium}
        partnerName={bundle.partnerName}
        details={details}
        onDetails={setDetails}
        bundle={bundle}
        blocked={chosen ? (blocked === "Opening the file." ? null : blocked) : "Choose the file you want to print first."}
        file={current}
        making={making !== null}
        onMakeFile={() => void makeFile()}
        onSent={recordSend}
      />
    </div>
  );
}

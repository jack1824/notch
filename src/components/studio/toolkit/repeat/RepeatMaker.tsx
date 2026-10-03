"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { uploadImage } from "@/app/studio/actions";
import { saveRepeat } from "@/app/studio/tools/repeat-maker/actions";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Field";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { RepeatMakerView } from "@/lib/data/repeat";
import type { ToolItemOption } from "@/lib/data/toolkit-common";
import { MAX_IMAGE_BYTES } from "@/lib/files";
import { appendImageFacts, readImage } from "@/lib/image-prep";
import { summarizeChecks, type CheckFix } from "@/lib/preflight";
import { cmToPx, formatCm, type RepeatGeometry } from "@/lib/repeat";
import { imageProblem, settle } from "@/lib/saving";
import type { Hex } from "@/lib/types";
import { CheckList } from "../print/CheckList";
import { PicturePicker } from "../print/PicturePicker";
import { RASTER_TYPES, type RasterFormat } from "../print/encode/raster";
import type { RasterJob } from "../print/raster";
import { downloadBlob, fileSizeLabel, makeRaster } from "../print/raster-client";
import {
  draftOf,
  draftPixels,
  geometryOf,
  NEW_DRAFT,
  repeatFileName,
  sameDraft,
  settingsOf,
  tileTitle,
  withTileWidth,
  type RepeatDraft,
} from "./draft";
import { BackgroundSwatches } from "./BackgroundSwatches";
import { ExportPanel, type ExportJob } from "./ExportPanel";
import { MotifPane, REPEAT_MAKER_HREF } from "./MotifPane";
import { RepeatPreview } from "./RepeatPreview";
import { RepeatSettings } from "./RepeatSettings";
import { pixelGeometry } from "./tile";
import { useMotif, type LoadedMotif, type MotifSource } from "./useMotif";
import { checkKey, runRepeatCheck, settingProblems, useRepeatCheck } from "./useRepeatCheck";

// The Repeat Maker (docs/SCREENS.md §15, docs/BRANCH_AI_PLAN.md §4.1, RepeatMaker.dc.html): a
// header with "Make colorways" and "Export for printing", then the motif, the live tiled
// preview and the settings with the live print check and the export.
//
// What it saves: "Save repeat" makes the tile at its real size and DPI in the browser and
// saves it with the repeat (saveRepeat: a repeats row with the tile as its output picture,
// in the project's stage). "Export for printing" saves first when anything changed, then
// opens Print Studio on the saved tile. The downloads (the tile, or a length of fabric) are
// made in a worker band by band and never leave the browser. A motif uploaded here goes to
// the Swatchbook and the project (uploadImage) and is tiled at once from this browser.
//
// From xl (1280) it is the mockup's three panes, filling the viewport. From lg (1024) the
// motif sits over the preview and the settings keep their column. Below lg everything
// stacks: the motif, the preview, "Edit repeat" (the settings in a sheet, with a small copy
// of the preview pinned at its top), the print check and the export.

/** The most pixels a fabric length may have: about 1 GB of pixels while it is made. */
const MAX_LENGTH_PIXELS = 250_000_000;

/** A finished save, kept to tell what is unsaved. */
interface Saved {
  repeatId: string;
  draft: RepeatDraft;
  outputItemId: string | null;
}

export interface RepeatMakerProps {
  view: RepeatMakerView;
  /** Called with the repeat's id after each save (RepeatMakerHost keeps the tool when the address then names it). */
  onSaved?: (repeatId: string) => void;
  className?: string;
}

function shortName(title: string): string {
  return title.split(",")[0].trim();
}

/**
 * Resolves once the address names the repeat (router.replace changes it when the renamed page
 * has loaded), or after 3 s. A navigation started sooner would cancel the rename, and Back
 * would then return to the blank ?new=1 page.
 */
function addressNames(repeatId: string): Promise<void> {
  return new Promise((resolve) => {
    const started = Date.now();
    const look = () => {
      if (new URLSearchParams(window.location.search).get("repeat") === repeatId || Date.now() - started > 3000) resolve();
      else window.setTimeout(look, 50);
    };
    look();
  });
}

export function RepeatMaker({ view, onSaved, className }: RepeatMakerProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { project } = view;
  const opened = useMemo(() => (view.repeat ? draftOf(view.repeat) : NEW_DRAFT), [view.repeat]);
  const [draft, setDraft] = useState<RepeatDraft>(opened);
  const [saved, setSaved] = useState<Saved | null>(
    view.repeat ? { repeatId: view.repeat.id, draft: opened, outputItemId: view.repeat.output_item_id } : null,
  );
  const [upload, setUpload] = useState<{ file: File; itemId: string | null; label: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showLines, setShowLines] = useState(true);
  const [format, setFormat] = useState<RasterFormat>("png");
  const [lengthM, setLengthM] = useState(1);
  const [job, setJob] = useState<ExportJob>({ phase: "idle" });
  const [saveError, setSaveError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const working = job.phase === "working";

  // The motif to tile: an upload on its way (from this browser), else the chosen picture.
  const chosen = view.motifs.find((motif) => motif.id === draft.motifItemId) ?? null;
  const source: MotifSource | null = upload
    ? { key: upload.itemId ?? "upload", src: null, file: upload.file, label: upload.label, palette: [] }
    : chosen
      ? { key: chosen.id, src: chosen.src, label: chosen.label, palette: chosen.palette }
      : null;
  const motifState = useMotif(source, draft.background);
  // While a new motif opens, the last one stays on screen.
  const motif = motifState.phase === "ready" ? motifState.motif : motifState.phase === "loading" ? motifState.previous : null;

  const problems = useMemo(() => settingProblems(draft), [draft]);
  const check = useRepeatCheck(motif, draft, problems);
  const current = check !== null && motif !== null && check.key === checkKey(motif, draft);
  const checks = check?.checks ?? [];
  const summary = summarizeChecks(checks);

  // Stop a file being made when the tool goes.
  useEffect(() => () => abort.current?.abort(), []);

  const unsaved = !saved || !sameDraft(saved.draft, draft);
  // Work that leaving would lose: changes to a saved repeat, or a new one with its motif.
  const dirty = unsaved && (saved !== null || draft.motifItemId !== null);

  // Leaving or reloading the page with unsaved work asks first (the browser's own question).
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const blocked =
    motif === null
      ? motifState.phase === "error"
        ? motifState.message
        : "Choose a motif first."
      : uploading
        ? "The motif is still uploading."
        : motif.sample
          ? "Upload the motif's file to save or export this repeat. The drawn sample only stands in for it."
          : problems.length > 0
            ? problems[0]
            : null;
  const downloadBlocked = summary.blocksExport ? "Fix the errors in the print check to download." : null;

  const pixels = draftPixels(draft);
  const block = draft.layout !== "straight" && pixels.block ? pixels.block : null;
  const tileInfo = block
    ? `${block.columns} x ${block.rows} block, ${formatCm(block.widthCm)} x ${formatCm(block.heightCm)} cm, ${block.widthPx} x ${block.heightPx} px. It repeats straight, so any printer can set it.`
    : `One tile, ${pixels.widthPx} x ${pixels.heightPx} px at ${draft.dpi} DPI.`;
  const lengthPx = { width: cmToPx(draft.fabricWidthCm, draft.dpi), height: cmToPx(lengthM * 100, draft.dpi) };
  const lengthTooLarge = lengthPx.width * lengthPx.height > MAX_LENGTH_PIXELS || !(lengthPx.height > 0);
  const lengthInfo = {
    tooLarge: lengthTooLarge,
    text: lengthTooLarge
      ? `${lengthPx.width} x ${lengthPx.height} px is more than this browser can make at once. Choose ${draft.dpi > 150 ? "150 DPI or " : ""}a shorter length.`
      : `${formatCm(draft.fabricWidthCm)} cm x ${formatCm(lengthM * 100)} cm, ${lengthPx.width} x ${lengthPx.height} px`,
  };

  function update(next: RepeatDraft) {
    setSaveError(null);
    setDraft(next);
  }

  function chooseMotif(option: ToolItemOption) {
    setUpload(null);
    update({ ...draft, motifItemId: option.id });
  }

  async function uploadMotif(file: File) {
    const problem = imageProblem(file);
    if (problem) {
      toast({ title: problem });
      return;
    }
    setUpload({ file, itemId: null, label: file.name });
    setUploading(true);
    const form = new FormData();
    form.set("file", file);
    form.set("projectId", project.id);
    if (view.stage) form.set("stage", view.stage);
    appendImageFacts(form, await readImage(file));
    const result = await settle(uploadImage(form));
    setUploading(false);
    if (!result.ok) {
      setUpload(null);
      toast({ title: result.error });
      return;
    }
    setUpload({ file, itemId: result.value.id, label: file.name.replace(/\.[a-z0-9]+$/i, "") });
    setDraft((current) => ({ ...current, motifItemId: result.value.id }));
    // The new picture joins the pickers on the next render of the page.
    router.refresh();
  }

  function applyFix(fix: CheckFix) {
    if (fix.id === "set_tile_width" && fix.value) update(withTileWidth(draft, fix.value));
    else if (fix.id === "export_at_dpi" && fix.value) update({ ...draft, dpi: fix.value });
  }

  function openRepeat(id: string | null) {
    if (dirty && !window.confirm("Open another repeat? Your changes to this one are not saved.")) return;
    router.push(
      `${REPEAT_MAKER_HREF}?project=${encodeURIComponent(project.id)}${id ? `&repeat=${encodeURIComponent(id)}` : "&new=1"}`,
      {
        scroll: false,
      },
    );
  }

  /** The job that draws `area` from the motif at the draft's export size. */
  function rasterJob(target: LoadedMotif, area: { width: number; height: number }, fileFormat: RasterFormat): RasterJob {
    const geometry: RepeatGeometry = pixelGeometry(geometryOf(draft), pixels.widthPx, pixels.heightPx);
    return {
      tile: {
        kind: "motif",
        motif: target.image,
        motifSize: { width: target.width, height: target.height },
        spec: { ...geometry, scale: draft.scale, rotation: draft.rotation, spacing: draft.spacing, background: draft.background },
      },
      tileWidthPx: pixels.widthPx,
      tileHeightPx: pixels.heightPx,
      geometry,
      areaWidthPx: area.width,
      areaHeightPx: area.height,
      format: fileFormat,
      dpi: draft.dpi,
      alpha: false,
    };
  }

  /** Makes a file, with the tape showing progress; null when stopped or failed (said in a toast). */
  async function make(what: "save" | "tile" | "length", run: RasterJob, share = 1): Promise<Blob | null> {
    const controller = new AbortController();
    abort.current = controller;
    setJob({ phase: "working", what, done: 0 });
    try {
      return await makeRaster(run, {
        signal: controller.signal,
        onProgress: (done) => setJob({ phase: "working", what, done: done * share }),
      });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        toast({ title: "The file was not made. This device may not have the memory for it; try a lower DPI." });
      }
      setJob({ phase: "idle" });
      return null;
    } finally {
      if (abort.current === controller) abort.current = null;
    }
  }

  async function save(): Promise<Saved | null> {
    if (blocked || working || !motif || !draft.motifItemId) return null;
    const blob = await make("save", rasterJob(motif, { width: pixels.widthPx, height: pixels.heightPx }, "png"), 0.8);
    if (!blob) return null;
    const result = runRepeatCheck(motif, draft);
    const form = new FormData();
    form.set(
      "meta",
      JSON.stringify({
        repeatId: saved?.repeatId ?? null,
        projectId: project.id,
        stage: view.stage,
        motifItemId: draft.motifItemId,
        layout: draft.layout,
        offsetXPct: draft.offsetXPct,
        offsetYPct: draft.offsetYPct,
        tileWidthCm: draft.tileWidthCm,
        tileHeightCm: draft.tileHeightCm,
        dpi: draft.dpi,
        settings: settingsOf(draft),
        preflight: result?.checks ?? checks,
        title: tileTitle(draft),
      }),
    );
    const fits = blob.size <= MAX_IMAGE_BYTES;
    if (fits) {
      form.set("file", new File([blob], repeatFileName(draft, "tile", "png"), { type: "image/png" }));
      appendImageFacts(form, await readImage(blob));
    }
    setJob({ phase: "working", what: "save", done: 0.9 });
    const outcome = await settle(saveRepeat(form));
    setJob({ phase: "idle" });
    if (!outcome.ok) {
      setSaveError(outcome.error);
      toast({ title: outcome.error });
      return null;
    }
    const next: Saved = { repeatId: outcome.value.repeatId, draft, outputItemId: outcome.value.outputItemId };
    setSaved(next);
    onSaved?.(next.repeatId);
    // The address names the saved repeat, so a reload or a later visit opens it, not a blank
    // one (?new=1). RepeatMakerHost keeps this tool as it is through that change.
    if (view.repeat?.id !== next.repeatId) {
      router.replace(
        `${REPEAT_MAKER_HREF}?project=${encodeURIComponent(project.id)}&repeat=${encodeURIComponent(next.repeatId)}`,
        { scroll: false },
      );
    }
    toast(
      fits
        ? {
            title: "Repeat saved",
            description: `The tile is in ${shortName(project.title)} and your Swatchbook.`,
            action: { label: "Open Workbench", href: project.href },
          }
        : {
            title: "Repeat settings saved",
            description: `The tile is ${fileSizeLabel(blob.size)}, over the 15 MB the Studio keeps. Download it to keep the file.`,
          },
    );
    return next;
  }

  async function exportForPrinting() {
    if (blocked || working) return;
    const done = unsaved || !saved?.outputItemId ? await save() : saved;
    if (!done) return;
    if (!done.outputItemId) {
      toast({ title: "Print Studio needs the saved tile. Lower the DPI so the tile fits in 15 MB, then save again." });
      return;
    }
    if (view.repeat?.id !== done.repeatId) await addressNames(done.repeatId);
    router.push(
      `/studio/tools/print-studio?project=${encodeURIComponent(project.id)}&item=${encodeURIComponent(done.outputItemId)}&repeat=${encodeURIComponent(done.repeatId)}&preset=fabric_sample`,
    );
  }

  async function downloadTile() {
    if (blocked || downloadBlocked || working || !motif) return;
    const area = block ? { width: block.widthPx, height: block.heightPx } : { width: pixels.widthPx, height: pixels.heightPx };
    const blob = await make("tile", rasterJob(motif, area, format));
    if (!blob) return;
    setJob({ phase: "idle" });
    const name = repeatFileName(draft, block ? "block" : "tile", RASTER_TYPES[format].extension);
    downloadBlob(blob, name);
    toast({
      title: `Downloaded ${name}`,
      description: `${fileSizeLabel(blob.size)}, ${area.width} x ${area.height} px at ${draft.dpi} DPI.`,
    });
  }

  async function downloadLength() {
    if (blocked || downloadBlocked || working || !motif || lengthTooLarge) return;
    const blob = await make("length", rasterJob(motif, lengthPx, format));
    if (!blob) return;
    setJob({ phase: "idle" });
    const name = repeatFileName(draft, "length", RASTER_TYPES[format].extension);
    downloadBlob(blob, name);
    toast({
      title: `Downloaded ${name}`,
      description: `${fileSizeLabel(blob.size)}, ${formatCm(draft.fabricWidthCm)} cm x ${formatCm(lengthM * 100)} cm.`,
    });
  }

  const saveStatus = saveError
    ? { text: saveError, tone: "error" as const }
    : working && job.what === "save"
      ? { text: "Saving", tone: "quiet" as const }
      : !saved
        ? { text: "Not saved yet", tone: "quiet" as const }
        : unsaved
          ? { text: "Changes not saved", tone: "quiet" as const }
          : { text: saved.outputItemId ? "Saved with its tile" : "Settings saved", tone: "quiet" as const };

  const overlay =
    motif === null ? (
      <div className="flex max-w-[360px] flex-col items-center gap-4 text-center">
        <p className="text-16 leading-normal text-ink-2">
          {motifState.phase === "error"
            ? motifState.message
            : motifState.phase === "loading"
              ? "Opening the motif."
              : "Choose a motif to see it in repeat, at its real size on the fabric."}
        </p>
        {motifState.phase === "loading" ? null : (
          <Button variant="outline" size="md" onClick={() => setPickerOpen(true)}>
            Choose a motif
          </Button>
        )}
      </div>
    ) : null;

  const mismatch = current && check?.edges ? { seams: check.edges.seams, tileSize: check.tileSize } : null;
  const checkList = (headingId: string, extra?: string) => (
    <CheckList
      headingId={headingId}
      checks={checks}
      pending={!current && checks.length > 0}
      onFix={applyFix}
      canFix={(fix) => fix.id === "set_tile_width" || fix.id === "export_at_dpi"}
      empty={<p className="text-13 text-ink-2">{problems[0] ?? "The check runs once there is a motif."}</p>}
      className={extra}
    />
  );
  const exportPanel = (
    <ExportPanel
      blocked={blocked}
      downloadBlocked={downloadBlocked}
      format={format}
      onFormat={setFormat}
      tileInfo={tileInfo}
      lengthM={lengthM}
      onLength={(metres) => setLengthM(Math.min(10, Math.max(0.1, metres)))}
      lengthInfo={lengthInfo}
      job={job}
      saveStatus={saveStatus}
      onSave={() => void save()}
      onDownloadTile={() => void downloadTile()}
      onDownloadLength={() => void downloadLength()}
      onStop={() => abort.current?.abort()}
    />
  );

  return (
    <div className={cx("flex flex-col lg:h-dvh", className)}>
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-5 sm:px-5 lg:flex-nowrap lg:px-7 lg:py-5.5">
        <div className="flex min-w-0 basis-full flex-col gap-1 sm:flex-1 sm:basis-auto">
          <p className="truncate text-13 whitespace-pre text-ink-2">{view.context}</p>
          <h1 className="font-serif text-40 leading-none">Repeat Maker</h1>
        </div>
        <Button asChild variant="outline" size="md">
          <Link
            href={
              saved
                ? `/studio/tools/colorways?project=${encodeURIComponent(project.id)}&repeat=${encodeURIComponent(saved.repeatId)}`
                : view.colorwaysHref
            }
          >
            Make colorways
          </Link>
        </Button>
        <Button
          variant="primary"
          size="md"
          aria-disabled={blocked !== null || working || undefined}
          // An unavailable button still says why when pressed.
          onClickCapture={() => {
            if (blocked && !working) toast({ title: blocked });
          }}
          onClick={() => void exportForPrinting()}
        >
          Export for printing
        </Button>
      </header>

      <div className="flex flex-col lg:min-h-0 lg:flex-1 lg:flex-row">
        <div className="relative flex min-w-0 flex-col lg:min-h-0 lg:flex-1 lg:overflow-y-auto xl:flex-row">
          <MotifPane
            project={project}
            projects={view.projects}
            repeats={view.repeats}
            repeatId={saved?.repeatId ?? null}
            onOpenRepeat={openRepeat}
            onBeforeOpenProject={() => !dirty || window.confirm("Open another project? Your changes to this repeat are not saved.")}
            motif={
              motifState.phase === "loading" && motifState.previous ? { phase: "ready", motif: motifState.previous } : motifState
            }
            motifLabel={upload?.label ?? chosen?.label ?? null}
            onReplace={() => setPickerOpen(true)}
            uploading={uploading}
            backgrounds={view.backgrounds}
            background={draft.background}
            onBackground={(background: Hex) => update({ ...draft, background })}
            showLines={showLines}
            onShowLines={setShowLines}
            locked={working}
          />

          <RepeatPreview
            motif={motif}
            draft={draft}
            showLines={showLines}
            mismatch={mismatch}
            overlay={overlay}
            className="h-[340px] shrink-0 sm:h-[440px] lg:h-auto lg:min-h-[440px] lg:flex-1 lg:shrink"
          />

          <div className="flex flex-col gap-6 px-4 pt-5 pb-8 sm:px-5 lg:hidden">
            <Sheet
              title="Edit repeat"
              trigger={
                <Button variant="outline" size="lg" className="w-full sm:w-auto sm:self-start" disabled={working}>
                  Edit repeat
                </Button>
              }
            >
              {/* The preview stays in sight above the settings as they scroll. */}
              <div className="sticky -top-3 z-10 -mx-5 border-b border-line bg-paper px-5 py-2 md:-top-6 md:-mx-6 md:px-6">
                <RepeatPreview motif={motif} draft={draft} showLines={showLines} compact className="h-[150px]" />
              </div>
              <BackgroundSwatches
                backgrounds={view.backgrounds}
                value={draft.background}
                onChange={(background) => update({ ...draft, background })}
                disabled={working}
              />
              <Checkbox checked={showLines} onChange={(event) => setShowLines(event.target.checked)}>
                Show tile lines
              </Checkbox>
              <RepeatSettings draft={draft} onChange={update} problems={problems} locked={working} />
              <SheetClose asChild>
                <Button variant="primary" size="lg" className="mt-2 w-full">
                  Done
                </Button>
              </SheetClose>
            </Sheet>
            {checkList("repeat-check-phone")}
            <div className="border-t border-line pt-4">{exportPanel}</div>
          </div>
        </div>

        <aside
          aria-label="Repeat settings"
          className="relative hidden w-[320px] shrink-0 flex-col gap-4 overflow-y-auto border-l border-line p-5 lg:flex [&>*]:shrink-0"
        >
          <RepeatSettings part="main" draft={draft} onChange={update} problems={problems} locked={working} />
          {checkList("repeat-check", "border-t border-line pt-3.5")}
          <RepeatSettings
            part="more"
            draft={draft}
            onChange={update}
            problems={problems}
            locked={working}
            className="border-t border-line pt-3.5"
          />
          <div className="border-t border-line pt-3.5">{exportPanel}</div>
        </aside>
      </div>

      <PicturePicker
        title="Choose a motif"
        description="Tap a picture to tile it, or upload a new motif. It goes to your Swatchbook and this project."
        uploadLabel="Upload a motif"
        emptyText="None of your pictures has a file to tile yet. Upload the motif to start."
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        pictures={view.motifs}
        value={draft.motifItemId}
        projectName={shortName(project.title)}
        onChoose={chooseMotif}
        onUpload={(file) => void uploadMotif(file)}
        uploading={uploading}
      />
    </div>
  );
}

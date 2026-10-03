"use client";

import { Redo2, SlidersHorizontal, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { removeWeaveDraft, saveWeaveDraft } from "@/app/studio/tools/weave-studio/actions";
import { useHydrated, useMediaQuery } from "@/components/studio/swatchbook/useMediaQuery";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { WeaveStudioView } from "@/lib/data/weave";
import { settle } from "@/lib/saving";
import {
  DEFAULT_FLOAT_LIMIT,
  WEAVE_LIMITS,
  checkFloats,
  defaultDraft,
  draftProblems,
  drawdown,
  floatCells,
  largestCellSize,
  matchPreset,
  parseWif,
  renderDrawdown,
  renderFullDraft,
  setDensity,
  setEnds,
  setPicks,
  setShafts,
  setTreadles,
  setWarpColors,
  setWeftColors,
  toggleThreading,
  toggleTieup,
  toggleTreadling,
  wifFileName,
  writeWif,
  type ColorRun,
  type PresetId,
} from "@/lib/weave";
import { ColorRuns } from "./ColorRuns";
import { downloadBlob, pngOf } from "./download";
import { DraftGrid } from "./DraftGrid";
import { DrawdownCanvas } from "./DrawdownCanvas";
import { ExportPngMenu, type PngKind } from "./ExportPngMenu";
import { FabricPreview } from "./FabricPreview";
import { FloatCheck } from "./FloatCheck";
import {
  CELL_SIZES,
  MOCKUP_CELL,
  TOUCH_CELL,
  cellRuns,
  draftOf,
  pickPreset,
  pngFileName,
  record,
  redo,
  snapshotOf,
  startHistory,
  undo,
  wovenSize,
  zoomStep,
  type History,
  type WorkingDraft,
} from "./model";
import { NumberInput } from "./NumberInput";
import { SavedDrafts } from "./SavedDrafts";
import { Stepper } from "./Stepper";
import { WeaveLibrary } from "./WeaveLibrary";

// The Weave Draft Studio (docs/SCREENS.md §18; docs/BRANCH_AI_PLAN.md §4.3; the approved
// mockup docs/mockups/WeaveStudio.dc.html, whose script logic lives in the engine,
// src/lib/weave). The header names the project and stage and holds the two exports; the
// library is on the left; the dotted work area holds the threading, tie-up, treadling and the
// live drawdown; the right pane has the fabric preview, the warp and weft colors, EPI and PPI,
// the float check and "Save draft".
//
// The draft lives here, in the browser: every click goes through the engine's edits, with
// undo (Ctrl Z, Ctrl Shift Z), and "Save draft" (or Ctrl S) sends it to weave_drafts
// (./actions). A refresh after a save never replaces what is on screen; only opening another
// draft does (the view's openKey). Unsaved work is kept for this browser tab, so switching
// project or reloading offers it back, and closing the tab asks first.
//
// From 1280 it is the mockup's three columns, filling the viewport. From 1024 the library is a
// row over the editor and the right pane stays. Below 1024 everything stacks, with the colors
// and density in a sheet (SCREENS.md, the v2 rules for phones).

export interface WeaveStudioProps {
  view: WeaveStudioView;
}

interface Doc {
  history: History<WorkingDraft>;
  /** The saved row being edited, or null for a draft not saved yet. */
  savedId: string | null;
  /** The draft as last saved or opened, to tell whether anything changed since. */
  baseline: string;
  /** Grows each time a whole new weave arrives (the library, a WIF file), to weave it in. */
  weaveKey: number;
  /** Changes to this draft that this tab kept but never saved (a reload, another project picked). */
  restorable: WorkingDraft | null;
}

const STORAGE_PREFIX = "notch.weave.unsaved";
const MAX_WIF_BYTES = 2_000_000;
/** The view's openKey for ?draft=new (src/lib/data/weave.ts). */
const NEW_KEY = "new";

function storageKey(projectId: string, savedId: string | null): string {
  return `${STORAGE_PREFIX}:${projectId}:${savedId ?? "new"}`;
}

/** What this tab kept for a draft; null on the server, without storage, or for anything unreadable. */
function readStored(key: string): WorkingDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkingDraft;
    return parsed &&
      typeof parsed === "object" &&
      typeof parsed.name === "string" &&
      draftProblems(draftOf(parsed)).length === 0
      ? parsed
      : null;
  } catch {
    return null;
  }
}

function docOf(view: WeaveStudioView): Doc {
  const draft: WorkingDraft = view.draft ? { ...draftOf(view.draft), name: view.draft.name } : defaultDraft();
  const baseline = snapshotOf(draft);
  const savedId = view.draft?.id ?? null;
  // Read once, as the draft opens; the page shows it only after hydrating (useHydrated).
  const stored = readStored(storageKey(view.project.id, savedId));
  return {
    history: startHistory(draft),
    savedId,
    baseline,
    weaveKey: 0,
    restorable: stored && snapshotOf(stored) !== baseline ? stored : null,
  };
}

function forget(key: string): void {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Storage is off; nothing was kept.
  }
}

const isTextField = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.matches("input:not([type=checkbox]):not([type=radio]):not([type=color]), textarea"));

export function WeaveStudio({ view }: WeaveStudioProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { project } = view;

  const [doc, setDoc] = useState<Doc>(() => docOf(view));
  // The address last seen (the view's openKey), and the one the studio is moving to itself
  // (an imported file goes to ?draft=new), whose arrival keeps what is on screen.
  const [seen, setSeen] = useState<{ key: string; adopt: string | null }>({ key: view.openKey, adopt: null });
  // Another draft was opened (a link, "Start a new draft", a delete, which opens a new draft):
  // start over from it. A new address for the draft just saved, or for the file just imported,
  // keeps what is on screen.
  if (view.openKey !== seen.key) {
    const keep = (view.draft !== null && view.draft.id === doc.savedId) || view.openKey === seen.adopt;
    setSeen({ key: view.openKey, adopt: null });
    if (!keep) setDoc(docOf(view));
  }

  const draft = doc.history.present;
  const dirty = snapshotOf(draft) !== doc.baseline;
  const { ends, picks } = { ends: draft.threading.length, picks: draft.treadling.length };
  const currentPreset = useMemo(() => matchPreset(draft), [draft]);

  const [saving, setSaving] = useState(false);
  const [limit, setLimit] = useState(DEFAULT_FLOAT_LIMIT);
  const [showFloat, setShowFloat] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const hydrated = useHydrated();
  const restorable = hydrated ? doc.restorable : null;

  // Cells start at the mockup's 13px, 20px on touch screens; zoom changes them. A large draft
  // gets the largest size the browser can still paint.
  const coarse = useMediaQuery("(pointer: coarse)", false);
  const [zoom, setZoom] = useState<number | null>(null);
  const wanted = zoom ?? (coarse ? TOUCH_CELL : MOCKUP_CELL);
  const fitMax = Math.max(1, largestCellSize(draft, { grid: true, max: CELL_SIZES.at(-1) }));
  const cell = Math.min(wanted, fitMax);

  const cells = useMemo(() => drawdown(draft), [draft]);
  const check = useMemo(() => checkFloats(cells, { limit }), [cells, limit]);
  const outline = useMemo(
    () => (showFloat && check.worst ? cellRuns(floatCells(check.worst, ends, picks)) : []),
    [showFloat, check, ends, picks],
  );

  // ---------------------------------------------------------------------------------------
  // Edits
  // ---------------------------------------------------------------------------------------

  const edit = useCallback((recipe: (current: WorkingDraft) => WorkingDraft, options: { weave?: boolean } = {}) => {
    setDoc((current) => {
      let next: WorkingDraft;
      try {
        next = recipe(current.history.present);
      } catch {
        return current;
      }
      if (next === current.history.present) return current;
      return {
        ...current,
        history: record(current.history, next),
        weaveKey: current.weaveKey + (options.weave ? 1 : 0),
      };
    });
  }, []);

  const rename = (name: string) =>
    setDoc((current) => ({
      ...current,
      history: { ...current.history, present: { ...current.history.present, name } },
    }));

  const pick = (id: PresetId) => edit((current) => pickPreset(current, id), { weave: true });
  const back = useCallback(() => setDoc((current) => ({ ...current, history: undo(current.history) })), []);
  const forward = useCallback(() => setDoc((current) => ({ ...current, history: redo(current.history) })), []);

  function setRuns(system: "warp" | "weft", runs: ColorRun[]) {
    edit((current) => (system === "warp" ? setWarpColors(current, runs) : setWeftColors(current, runs)));
  }

  // ---------------------------------------------------------------------------------------
  // Saving, deleting, unsaved work
  // ---------------------------------------------------------------------------------------

  const key = storageKey(project.id, doc.savedId);

  // While there are changes, they are kept for this tab; closing it asks first.
  useEffect(() => {
    if (!dirty) {
      // Back to the saved draft (an undo): nothing to keep, unless an offer is still open.
      if (!doc.restorable) forget(key);
      return;
    }
    try {
      window.sessionStorage.setItem(key, JSON.stringify(draft));
    } catch {
      // Storage is off: closing the tab still asks.
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, draft, key, doc.restorable]);

  const save = useCallback(async () => {
    if (saving) return;
    const sent = { ...draft, name: draft.name.trim() || "Untitled draft" };
    const problems = draftProblems(draftOf(sent));
    if (problems.length > 0) {
      toast({ title: problems[0] });
      return;
    }
    setSaving(true);
    const wasNew = doc.savedId === null;
    const result = await settle(
      saveWeaveDraft({ draftId: doc.savedId, projectId: project.id, name: sent.name, draft: draftOf(sent) }),
    );
    setSaving(false);
    if (!result.ok) {
      toast({ title: result.error });
      return;
    }
    forget(storageKey(project.id, doc.savedId));
    forget(storageKey(project.id, result.value.id));
    setDoc((current) => ({
      ...current,
      restorable: null,
      savedId: result.value.id,
      baseline: snapshotOf(sent),
      // The name it was saved under, without adding a step to undo.
      history: current.history.present === draft ? { ...current.history, present: sent } : current.history,
    }));
    toast({ title: wasNew ? "Draft saved to the project" : "Draft saved" });
    // The new draft gets its own address, so a reload or a shared link opens it.
    if (wasNew) router.replace(result.value.href, { scroll: false });
  }, [saving, draft, doc.savedId, project.id, router, toast]);

  async function remove() {
    if (!doc.savedId || deleting) return;
    setDeleting(true);
    const result = await settle(removeWeaveDraft(doc.savedId));
    setDeleting(false);
    if (!result.ok) {
      toast({ title: result.error });
      return;
    }
    forget(key);
    setDeleteOpen(false);
    toast({ title: "Draft deleted" });
    router.push(result.value.href, { scroll: false });
  }

  function restore() {
    if (!restorable) return;
    edit(() => restorable, { weave: true });
    setDoc((current) => ({ ...current, restorable: null }));
  }

  function discard() {
    forget(key);
    setDoc((current) => ({ ...current, restorable: null }));
  }

  // Ctrl S saves; Ctrl Z and Ctrl Shift Z (or Ctrl Y) undo and redo the draft, but not text
  // being typed, which has its own undo.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const k = event.key.toLowerCase();
      if (k === "s") {
        event.preventDefault();
        void save();
      } else if ((k === "z" || k === "y") && !isTextField(event.target)) {
        event.preventDefault();
        if (k === "y" || event.shiftKey) forward();
        else back();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [save, back, forward]);

  // ---------------------------------------------------------------------------------------
  // Files
  // ---------------------------------------------------------------------------------------

  async function exportPng(kind: PngKind) {
    const size = largestCellSize(draft, kind === "full" ? { full: true, max: MOCKUP_CELL } : { max: MOCKUP_CELL });
    if (size === 0) {
      toast({ title: "This draft is too large for a PNG. Make it smaller first." });
      return;
    }
    try {
      const image =
        kind === "full"
          ? renderFullDraft(draft, { cellSize: size }, cells)
          : renderDrawdown(draft, { cellSize: size }, cells);
      downloadBlob(await pngOf(image), pngFileName(draft.name, kind));
      toast({ title: kind === "full" ? "Full draft exported as PNG" : "Drawdown exported as PNG" });
    } catch {
      toast({ title: "That PNG could not be made. Try again." });
    }
  }

  function exportWif() {
    let text: string;
    try {
      text = writeWif(draft, { author: view.author });
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : "This draft cannot be exported yet." });
      return;
    }
    downloadBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), wifFileName(draft.name));
    toast({ title: "WIF file exported", description: "Open it in your loom software." });
  }

  async function importWif(file: File) {
    if (file.size > MAX_WIF_BYTES) {
      toast({ title: "That file is too large to be a WIF draft." });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      toast({ title: "That file could not be read. Try again." });
      return;
    }
    const result = parseWif(text);
    if (!result.ok) {
      toast({ title: result.error });
      return;
    }
    const name = result.draft.name.trim() || file.name.replace(/\.wif$/i, "");
    // A new document: saving it adds a draft to the project, and the open one stays as it was
    // (its unsaved changes, if any, stay kept for this tab). Undo starts over with the file, so
    // it never walks back into a saved draft that is no longer attached.
    setDoc((current) => ({
      history: startHistory({ ...result.draft, name }),
      savedId: null,
      baseline: "",
      weaveKey: current.weaveKey + 1,
      restorable: null,
    }));
    // The address says "new draft" too, so a reload finds the file where this tab kept it.
    if (view.openKey !== NEW_KEY) {
      setSeen((current) => ({ ...current, adopt: NEW_KEY }));
      router.replace(view.newDraftHref, { scroll: false });
    }
    toast({
      title: `Opened ${name}. Save it to keep it.`,
      description: result.warnings.slice(0, 2).join(" ") || undefined,
    });
  }

  // ---------------------------------------------------------------------------------------
  // Layout
  // ---------------------------------------------------------------------------------------

  const status = saving ? "Saving" : !doc.savedId ? "Not saved yet" : dirty ? "Unsaved changes" : "Saved";
  const sizeLine = `${ends} ends x ${picks} picks  |  ${wovenSize(draft)}`;

  const settings = (
    <div className="flex flex-col gap-5">
      <ColorRuns
        system="warp"
        runs={draft.warp_colors}
        onChange={(runs) => setRuns("warp", runs)}
        palette={project.palette}
      />
      <ColorRuns
        system="weft"
        runs={draft.weft_colors}
        onChange={(runs) => setRuns("weft", runs)}
        palette={project.palette}
      />
      <div className="flex gap-2.5">
        <label className="flex flex-1 flex-col gap-1 text-13 text-ink-2">
          Ends per inch
          <NumberInput
            value={draft.epi}
            min={WEAVE_LIMITS.minDensity}
            max={WEAVE_LIMITS.maxDensity}
            onCommit={(epi) => edit((current) => setDensity(current, { epi }))}
            className="w-full border-ink"
          />
        </label>
        <label className="flex flex-1 flex-col gap-1 text-13 text-ink-2">
          Picks per inch
          <NumberInput
            value={draft.ppi}
            min={WEAVE_LIMITS.minDensity}
            max={WEAVE_LIMITS.maxDensity}
            onCommit={(ppi) => edit((current) => setDensity(current, { ppi }))}
            className="w-full border-ink"
          />
        </label>
      </div>
    </div>
  );

  const savedDrafts = (className: string) => (
    <SavedDrafts
      project={project}
      projects={view.projects}
      drafts={view.drafts}
      openId={doc.savedId}
      newHref={view.newDraftHref}
      basePath={view.basePath}
      onImport={importWif}
      className={className}
    />
  );

  return (
    <div className="flex flex-col lg:h-dvh">
      <header className="flex flex-col gap-4 border-b border-line px-4 py-5 sm:px-5 lg:flex-row lg:items-center lg:gap-3 lg:px-7 lg:py-5.5">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-13 whitespace-pre-wrap text-ink-2">{view.contextLine}</p>
          <h1 className="font-serif text-34 leading-none md:text-40">Weave Draft Studio</h1>
        </div>
        <div className="flex flex-wrap gap-3">
          <ExportPngMenu onExport={exportPng} />
          <Button variant="primary" size="md" onClick={exportWif}>
            Export WIF for loom software
          </Button>
        </div>
      </header>

      <div
        className={cx(
          "grid min-h-0 flex-1 grid-cols-1",
          // The right pane is the mockup's 320 plus its border, so the fabric preview gets its 280.
          "lg:grid-cols-[minmax(0,1fr)_321px] lg:grid-rows-[auto_minmax(0,1fr)]",
          "xl:grid-cols-[200px_minmax(0,1fr)_321px] xl:grid-rows-[minmax(0,1fr)]",
        )}
      >
        <div className="relative flex min-w-0 flex-col gap-6 border-b border-line p-4 sm:p-5 lg:col-start-1 lg:row-start-1 xl:overflow-y-auto xl:border-r xl:border-b-0">
          <WeaveLibrary current={currentPreset} onPick={pick} />
          {savedDrafts("hidden border-t border-line pt-5 xl:flex")}
        </div>

        <div className="flex min-w-0 flex-col lg:col-start-1 lg:row-start-2 lg:min-h-0 xl:col-start-2 xl:row-start-1">
          <div
            role="toolbar"
            aria-label="Loom"
            className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-line bg-paper px-4 py-3 sm:px-5 lg:px-7"
          >
            <Stepper
              label="Shafts"
              value={draft.shafts}
              min={WEAVE_LIMITS.minShafts}
              max={WEAVE_LIMITS.maxShafts}
              onChange={(n) => edit((current) => setShafts(current, n))}
              decreaseLabel="Fewer shafts"
              increaseLabel="More shafts"
              minNote={`A draft needs at least ${WEAVE_LIMITS.minShafts} shafts.`}
              maxNote={`The studio works with up to ${WEAVE_LIMITS.maxShafts} shafts for now.`}
            />
            <Stepper
              label="Treadles"
              value={draft.treadles}
              min={WEAVE_LIMITS.minTreadles}
              max={WEAVE_LIMITS.maxTreadles}
              onChange={(n) => edit((current) => setTreadles(current, n))}
              decreaseLabel="Fewer treadles"
              increaseLabel="More treadles"
              minNote={`A draft needs at least ${WEAVE_LIMITS.minTreadles} treadles.`}
              maxNote={`The studio works with up to ${WEAVE_LIMITS.maxTreadles} treadles for now.`}
            />
            <label className="flex items-center gap-2 text-13 text-ink-2">
              Ends
              <NumberInput
                value={ends}
                min={WEAVE_LIMITS.minEnds}
                max={WEAVE_LIMITS.maxEnds}
                onCommit={(n) => edit((current) => setEnds(current, n))}
                className="w-16 border-line hover:border-chalk"
              />
            </label>
            <label className="flex items-center gap-2 text-13 text-ink-2">
              Picks
              <NumberInput
                value={picks}
                min={WEAVE_LIMITS.minPicks}
                max={WEAVE_LIMITS.maxPicks}
                onCommit={(n) => edit((current) => setPicks(current, n))}
                className="w-16 border-line hover:border-chalk"
              />
            </label>
          </div>

          <div className="relative flex flex-col bg-canvas pattern-dots lg:block lg:min-h-0 lg:flex-1">
            <div
              role="toolbar"
              aria-label="Edit and zoom"
              className="mx-4 mt-3 ml-auto flex w-max items-center gap-1 border border-line bg-card p-1 sm:mx-7 lg:absolute lg:right-4 lg:bottom-4 lg:z-10 lg:m-0"
            >
              <Button
                variant="quiet"
                size="sm"
                icon={Undo2}
                aria-label="Undo"
                aria-disabled={doc.history.past.length === 0 || undefined}
                onClick={back}
                className="border-transparent"
              />
              <Button
                variant="quiet"
                size="sm"
                icon={Redo2}
                aria-label="Redo"
                aria-disabled={doc.history.future.length === 0 || undefined}
                onClick={forward}
                className="border-transparent"
              />
              <span aria-hidden="true" className="mx-1 h-6 w-px bg-line" />
              <Stepper
                label="Zoom"
                value={cell}
                min={CELL_SIZES[0]}
                max={Math.min(CELL_SIZES.at(-1) ?? MOCKUP_CELL, fitMax)}
                onChange={setZoom}
                step={zoomStep}
                format={(n) => `${n} px`}
                decreaseLabel="Smaller cells"
                increaseLabel="Larger cells"
                className="[&>span:first-child]:sr-only [&>span:last-child]:border-0 [&_output]:min-w-13"
              />
            </div>
            <div className="overflow-auto lg:absolute lg:inset-0">
              <div className="inline-flex flex-col gap-1.5 px-4 py-6 sm:px-7 lg:pb-20">
                <div className="flex items-end gap-3.5">
                  <div className="flex flex-col gap-1">
                    <span className="text-13 text-ink-2">Threading, {ends} ends</span>
                    <DraftGrid
                      label={`Threading, ${ends} ends on ${draft.shafts} shafts`}
                      rows={draft.shafts}
                      cols={ends}
                      cell={cell}
                      isOn={(row, col) => draft.threading[col] === draft.shafts - 1 - row}
                      onToggle={(row, col) =>
                        edit((current) => toggleThreading(current, col, current.shafts - 1 - row))
                      }
                      cellLabel={(row, col) => `End ${col + 1}, shaft ${draft.shafts - row}`}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-13 text-ink-2">Tie-up</span>
                    <DraftGrid
                      label={`Tie-up, ${draft.treadles} treadles`}
                      rows={draft.shafts}
                      cols={draft.treadles}
                      cell={cell}
                      isOn={(row, col) => draft.tieup[col]?.includes(draft.shafts - 1 - row) ?? false}
                      onToggle={(row, col) => edit((current) => toggleTieup(current, col, current.shafts - 1 - row))}
                      cellLabel={(row, col) => `Treadle ${col + 1}, shaft ${draft.shafts - row}`}
                    />
                  </div>
                </div>
                <div className="flex items-start gap-3.5">
                  <div className="flex flex-col gap-1">
                    <DrawdownCanvas
                      draft={draft}
                      cells={cells}
                      cell={cell}
                      outline={outline}
                      weaveKey={doc.weaveKey}
                      label={`Drawdown, ${ends} ends by ${picks} picks. ${check.title}.`}
                    />
                    <span className="text-13 text-ink-2">Drawdown, {picks} picks</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <DraftGrid
                      label={`Treadling, ${picks} picks`}
                      rows={picks}
                      cols={draft.treadles}
                      cell={cell}
                      isOn={(row, col) => draft.treadling[row] === col}
                      onToggle={(row, col) => edit((current) => toggleTreadling(current, row, col))}
                      cellLabel={(row, col) => `Pick ${row + 1}, treadle ${col + 1}`}
                    />
                    <span className="text-13 text-ink-2">Treadling</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <aside
          aria-label="Fabric settings"
          className={cx(
            "relative flex min-w-0 flex-col gap-3.5 border-t border-line p-4 sm:p-5",
            "lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:overflow-y-auto lg:border-t-0 lg:border-l",
            "xl:col-start-3 xl:row-span-1",
          )}
        >
          <section aria-labelledby="fabric-preview" className="flex flex-col gap-2.5">
            <h2 id="fabric-preview" className="text-14 font-semibold">
              Fabric preview
            </h2>
            <FabricPreview
              draft={draft}
              cells={cells}
              label={`The cloth this draft weaves, ${ends} ends by ${picks} picks`}
            />
            <p className="font-mono text-12 whitespace-pre-wrap text-chalk">{sizeLine}</p>
          </section>

          <div className="hidden lg:block">{settings}</div>
          <Button
            variant="outline"
            size="md"
            icon={SlidersHorizontal}
            className="self-start lg:hidden"
            onClick={() => setSettingsOpen(true)}
          >
            Colors and density
          </Button>

          <FloatCheck
            check={check}
            showing={showFloat}
            onShowingChange={setShowFloat}
            limit={limit}
            onLimitChange={setLimit}
          />

          {/* The pane's action stays in view (the mockup's button at its foot): from 1024 the
              save area sticks to the bottom of the pane while the colors scroll under it. It
              reaches over the pane's padding (sticky stops at the padding, hence -bottom-5), so
              nothing shows below it. */}
          <section
            aria-label="Save"
            className={cx(
              "flex flex-col gap-3 border-t border-line pt-4",
              "lg:sticky lg:-bottom-5 lg:z-10 lg:-mx-5 lg:mt-auto lg:bg-paper lg:px-5 lg:pb-5 xl:-mb-5",
            )}
          >
            {restorable ? (
              <div
                role="status"
                className="flex flex-col gap-2 border-l-2 border-indigo bg-card px-3 py-2.5 text-13 text-ink-2"
              >
                <span>This tab kept changes you did not save.</span>
                <span className="flex gap-4">
                  <button
                    type="button"
                    onClick={restore}
                    className="touch-target cursor-pointer font-semibold text-indigo hover:text-indigo-hover"
                  >
                    Bring them back
                  </button>
                  <button
                    type="button"
                    onClick={discard}
                    className="touch-target cursor-pointer text-ink-2 hover:text-ink"
                  >
                    Discard them
                  </button>
                </span>
              </div>
            ) : null}
            <Field label="Draft name">
              <TextInput
                value={draft.name}
                maxLength={80}
                autoComplete="off"
                onChange={(event) => rename(event.target.value)}
              />
            </Field>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Button variant="outline" size="md" aria-disabled={saving || undefined} onClick={() => void save()}>
                {saving ? "Saving draft" : "Save draft"}
              </Button>
              <p role="status" className="text-13 text-chalk">
                {status}
              </p>
              {doc.savedId ? (
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="touch-target ml-auto cursor-pointer text-13 text-ink-2 underline-offset-2 transition-colors hover:text-ink hover:underline"
                >
                  Delete draft
                </button>
              ) : null}
            </div>
            {doc.savedId ? (
              // "Save to Sample Log" (WeaveStudio.dc.html:95): the Sample Log opens its form with
              // a woven sample from this draft, as last saved.
              <Link
                href={`/studio/samples?from=weave&draft=${encodeURIComponent(doc.savedId)}`}
                className="touch-target self-start text-13 font-semibold text-indigo underline-offset-2 hover:underline"
              >
                Log a woven sample of this draft
              </Link>
            ) : null}
          </section>

          {savedDrafts("border-t border-line pt-5 xl:hidden")}
        </aside>
      </div>

      <Sheet open={settingsOpen} onOpenChange={setSettingsOpen} title="Colors and density" size="md">
        {settings}
      </Sheet>

      <Sheet
        open={deleteOpen}
        onOpenChange={(open) => (deleting ? undefined : setDeleteOpen(open))}
        title="Delete this draft?"
        description={`${draft.name || "This draft"} goes from the project. Files you exported stay where you saved them.`}
      >
        <div className="flex flex-wrap gap-3">
          <Button variant="dark" size="md" aria-disabled={deleting || undefined} onClick={() => void remove()}>
            {deleting ? "Deleting draft" : "Delete draft"}
          </Button>
          <Button variant="outline" size="md" onClick={() => setDeleteOpen(false)}>
            Keep it
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  addItemsToProject,
  lockProjectPalette,
  moveItemInProject,
  publishProject,
  removeItemFromProject,
  removeProjectPaletteColor,
  renameProject,
  saveStageBody,
  saveStageTitle,
  setChecklistItem,
  setProjectFinished,
  setStageDone,
  unpublishProject,
  uploadImage,
  type ActionResult,
} from "@/app/studio/actions";
import { addChecklistItems, removeChecklistItem } from "@/app/studio/stage-actions";
import { AiLogPanel } from "@/components/studio/assistant/AiLogPanel";
import { AssistantDrawer } from "@/components/studio/assistant/AssistantDrawer";
import { stageDropData, type ItemDragData, type StageDropData } from "@/components/studio/StudioDnd";
import { useMediaQuery, XL } from "@/components/studio/swatchbook/useMediaQuery";
import { Button } from "@/components/ui/Button";
import { Tag } from "@/components/ui/Chip";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { PickerItemView, StudioPictureView, WorkbenchProjectView } from "@/lib/data/studio";
import { shortDate } from "@/lib/dates";
import { appendImageFacts, readImage } from "@/lib/image-prep";
import { SAVE_FAILED } from "@/lib/saving";
import { stageToolLinks } from "@/lib/stage-tools";
import type { PaletteColor } from "@/lib/types";
import { DeleteProjectSheet } from "./DeleteProjectSheet";
import { EditStagesSheet } from "./EditStagesSheet";
import { PaletteBlock } from "./PaletteBlock";
import { PictureBoard, type UploadedPicture } from "./PictureBoard";
import { checkChosenFiles, refusedToast } from "./picture-files";
import { applyPictureChange, type PictureChange } from "./picture-state";
import { ProjectDetailsSheet } from "./ProjectDetailsSheet";
import { ProjectSidePanels } from "./ProjectSidePanels";
import { ProjectTitle } from "./ProjectTitle";
import { PublishActions } from "./PublishActions";
import { ReferencesStrip } from "./ReferencesStrip";
import { StagePanel } from "./StagePanel";
import { StageText } from "./StageText";
import { cleanStageText } from "./stage-text";
import { StageTrack } from "./StageTrack";
import { SwatchbookPicker, SwatchbookTray } from "./SwatchbookPicker";
import { TechPackPreview } from "./TechPackPreview";
import {
  applyLiveChange,
  initialLiveStages,
  liveProgress,
  liveStatuses,
  type LiveChange,
  type StageKey,
} from "./stage-state";
import { usePendingChanges } from "./usePendingChanges";
import { dropHint, useStageDrop, useStageDrops, type StageDropOutcome } from "./useStageDrops";
import { useStageEdits } from "./useStageEdits";

// The Workbench project page (docs/SCREENS.md §6, Workbench.dc.html; round 3, M6 and N1): the
// header with the editable title, the project's details line and its actions, the stage
// track, the selected stage's panel (its text, pictures, palette and list) with the
// references strip, and the right column. Everything the student changes here is saved to
// the local store by the server actions in src/app/studio/actions.ts and stage-actions.ts:
// the title and details, ticks, list items and done stages, the stages themselves (renamed,
// skipped, moved, added, removed), each stage's text and chapter title, pictures added from
// the Swatchbook or uploaded, removed, moved and made the cover, the palette, finishing,
// publishing and deleting. Each change shows at once, laid over the page's props while its
// action runs (usePendingChanges); the action refreshes the page, and the fresh props take
// over. A change the server refuses goes back, and a toast says why.
//
// Layout: at 1440 the stage panel and the 320px right column share the rest of the viewport
// height, as drawn. Below xl the right column moves under the stage panel (two panels to a
// row from md), and on phones everything stacks. At xl the column is shared: the project's
// panels, the Assistant drawer or, with a fine pointer, the Swatchbook tray, whose tiles drop
// onto the stage panel or the references strip; opening one closes the other. Elsewhere "Add
// from Swatchbook" opens the picker sheet.

export interface WorkbenchProjectProps {
  view: WorkbenchProjectView;
  initialStage: StageKey;
  /**
   * The tools can open this project: one in progress. Not a finished project; links to the
   * tools would open another project there.
   */
  toolsOpen: boolean;
}

/** A picture uploaded to a stage, shown from the chosen file until the saved one arrives. */
interface PendingUpload extends UploadedPicture {
  stage: StageKey;
  /** The saved item's id, once uploadImage has answered. */
  itemId: string | null;
}

/** The student's text for a stage: what she typed, and the saved text it was saved over. */
interface TypedText {
  text: string;
  /** The stage's saved text when this text was saved (undefined while it is not saved yet). */
  savedOver?: string | null;
}

type PaletteChange = { kind: "lock"; colors: PaletteColor[] } | { kind: "remove"; hex: string };

const NO_UPLOADS: PendingUpload[] = [];

const addUpload = (current: PendingUpload[], upload: PendingUpload) => [...current, upload];
/** A title or a state: the latest change wins. */
const latest = <T,>(_saved: T, next: T) => next;
const applyPalette = (palette: PaletteColor[], change: PaletteChange) =>
  change.kind === "lock" ? change.colors : palette.filter((color) => color.hex.toUpperCase() !== change.hex.toUpperCase());

/** Runs an action; a request that fails on the way (offline, the server gone) answers like a refused change. */
async function attempt<T>(action: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await action();
  } catch {
    return { ok: false, error: SAVE_FAILED };
  }
}

/** Stages whose content publishing needs (docs/SCREENS.md §6, Publish). */
const BRIEF: StageKey = "brief";
const FINAL: StageKey = "final";

/** At most this many items go in one add (MAX_ITEMS_PER_ADD). */
const PER_ADD = 50;

/** A Swatchbook item as a picture of the project, shown until the saved one arrives. */
function pictureOfItem(item: PickerItemView): StudioPictureView {
  return { id: item.id, kind: item.kind, src: item.src, cutoutSrc: null, color: item.color, garment: null, label: item.label, alt: item.alt, width: 0, height: 0 };
}

export function WorkbenchProject({ view, initialStage, toolsOpen }: WorkbenchProjectProps) {
  const { toast } = useToast();
  const baseId = useId();
  const tabId = (key: StageKey) => `${baseId}-tab-${key}`;
  const panelId = `${baseId}-panel`;
  const projectId = view.project.id;

  // The saved state from the props, with the changes still saving laid over it.
  const titles = usePendingChanges(view.project.title, view, latest<string>);
  const publishing = usePendingChanges(view.project.published, view, latest<boolean>);
  const finishing = usePendingChanges(view.project.finished, view, latest<boolean>);
  const palettes = usePendingChanges(view.project.palette, view, applyPalette);
  const edits = useStageEdits(projectId, view.stages, view);
  const pictureBase = useMemo(() => ({ stages: edits.stages, references: view.references }), [edits.stages, view.references]);
  const pictured = usePendingChanges(pictureBase, view, applyPictureChange);
  const stages = pictured.value.stages;
  const references = pictured.value.references;
  const savedLive = useMemo(() => initialLiveStages(stages), [stages]);
  const lives = usePendingChanges(savedLive, view, applyLiveChange);
  const pendingUploads = usePendingChanges(NO_UPLOADS, view, addUpload);
  const title = titles.value;
  const published = publishing.value;
  const finished = finishing.value;
  const palette = palettes.value;
  const live = lives.value;
  // An upload leaves the list when it fails, or once the refreshed props show its saved picture.
  const savedIds = useMemo(
    () => new Set(view.stages.flatMap((candidate) => candidate.pictures.map((picture) => picture.id))),
    [view.stages],
  );
  const uploads = pendingUploads.value.filter((upload) => !(upload.itemId && savedIds.has(upload.itemId)));
  // Uploads still on their way: publishing waits for them, so a look on screen is saved first.
  const inFlight = useRef(new Set<Promise<unknown>>());
  // List edits and ticks go to the server one after another, so indexes stay true.
  const listQueue = useRef<Promise<unknown>>(Promise.resolve());
  // Uploads go to the server one after another, in the order the files were chosen: the store
  // adds each picture at the end of its stage, so the first file chosen stays first (the cover).
  const uploadQueue = useRef<Promise<unknown>>(Promise.resolve());
  const [selected, setSelected] = useState<StageKey>(initialStage);
  // Each stage's text as the student last typed it here, so the publish check and a return to
  // the stage see it before its save lands. A failed save keeps it.
  const [texts, setTexts] = useState<Record<StageKey, TypedText>>({});
  // Publishing was tried while the brief or a final look was missing.
  const [blocked, setBlocked] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  // The right column at xl: the project's panels, the Assistant drawer (docs/SCREENS.md §13)
  // or the Swatchbook tray, one at a time. Below xl the Assistant is a dialog, and the
  // Swatchbook a sheet.
  const [aside, setAside] = useState<"panels" | "assistant" | "swatchbook">("panels");
  const assistantOpen = aside === "assistant";
  // The tray docks where there is room and a pointer to drag with.
  const isXl = useMediaQuery(XL, false);
  const coarse = useMediaQuery("(pointer: coarse)", false);
  const trayMode = isXl && !coarse;
  const trayOpen = trayMode && aside === "swatchbook";
  // What opened the tray, for focus to go back to when it closes.
  const trayOpener = useRef<HTMLElement | null>(null);
  // The "Stages | AI log" switch (docs/SCREENS.md §14).
  const [pageView, setPageView] = useState<"stages" | "log">("stages");
  // ?edit=stages opens "Edit stages" (from Settings, the command menu): with the page, and
  // again whenever the address gains it while the page is open, as the command menu does here.
  const editStages = useSearchParams().get("edit") === "stages";
  const [sheet, setSheet] = useState<"details" | "delete" | "stages" | "picker" | null>(editStages ? "stages" : null);
  const [editAsked, setEditAsked] = useState(editStages);
  if (editStages !== editAsked) {
    setEditAsked(editStages);
    if (editStages) setSheet("stages");
  }

  const statuses = useMemo(() => liveStatuses(stages, live), [stages, live]);
  const progress = useMemo(() => liveProgress(stages, live), [stages, live]);
  const stage = stages.find((candidate) => candidate.key === selected) ?? stages[0];

  /** The stage's text as shown: hers while it is unsaved or the page has not caught up, else the saved text. */
  function textOf(key: StageKey): string {
    const saved = stages.find((candidate) => candidate.key === key)?.body ?? null;
    const typed = texts[key];
    if (typed && (typed.savedOver === undefined || typed.savedOver === saved)) return typed.text;
    return saved ?? "";
  }
  // The latest saved texts, for a save that answers after the page has moved on.
  const savedBodies = useRef<Record<StageKey, string | null>>({});
  useEffect(() => {
    savedBodies.current = Object.fromEntries(stages.map((candidate) => [candidate.key, candidate.body]));
  }, [stages]);

  const brief = textOf(BRIEF);
  // What publishing still needs, as the student works: a brief (saved or just typed) and a
  // final look (saved or uploading).
  const missing = stages.filter((candidate) => {
    if (candidate.key === BRIEF) return brief.trim().length === 0;
    if (candidate.key === FINAL) {
      return candidate.pictures.length === 0 && !uploads.some((upload) => upload.stage === FINAL);
    }
    return false;
  });

  // Uploads show from object URLs: each one is let go once its tile has gone, and the rest
  // when the page closes.
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const shown = new Set(uploads.map((upload) => upload.url));
    urls.current.forEach((url) => {
      if (!shown.has(url)) URL.revokeObjectURL(url);
    });
    urls.current = shown;
  }, [uploads]);
  useEffect(() => {
    const list = urls;
    return () => list.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function setAssistantOpen(open: boolean) {
    setAside((current) => (open ? "assistant" : current === "assistant" ? "panels" : current));
  }

  /** "Add from Swatchbook": the tray where it docks, else the picker sheet. */
  function openSwatchbook() {
    if (!trayMode) {
      changeSheet("picker");
      return;
    }
    const active = document.activeElement;
    trayOpener.current = active instanceof HTMLElement && active !== document.body ? active : null;
    setAside("swatchbook");
  }

  function closeTray() {
    setAside("panels");
    const opener = trayOpener.current;
    trayOpener.current = null;
    if (opener?.isConnected) window.requestAnimationFrame(() => opener.focus({ preventScroll: true }));
  }

  function select(key: StageKey) {
    setSelected(key);
    // Keep the stage in the address, so a reload or a shared link opens the same stage.
    // The native history call updates the URL without asking the server for the page again.
    const url = new URL(window.location.href);
    url.searchParams.set("stage", key);
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
  }

  function changeSheet(next: typeof sheet) {
    setSheet(next);
    // "Edit stages" opened from ?edit=stages: the address drops it once the sheet closes, so
    // the next ?edit=stages opens it again.
    if (next !== "stages") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("edit")) {
        url.searchParams.delete("edit");
        window.history.replaceState(null, "", `${url.pathname}${url.search}`);
      }
    }
  }

  /** Shows a change at once and saves it; a refused change goes back with a toast. */
  async function save<C, T>(
    pending: { add: (change: C) => number; saved: (id: number) => void; failed: (id: number) => void },
    change: C,
    action: () => Promise<ActionResult<T>>,
  ): Promise<ActionResult<T>> {
    const id = pending.add(change);
    const result = await attempt(action);
    if (result.ok) {
      pending.saved(id);
    } else {
      pending.failed(id);
      toast({ title: result.error });
    }
    return result;
  }

  /** A change to the list or a tick, saved after the ones before it. */
  function saveLive<T>(change: LiveChange, action: () => Promise<ActionResult<T>>) {
    const run = listQueue.current.then(() => save(lives, change, action));
    listQueue.current = run.catch(() => undefined);
  }

  function rename(next: string) {
    void save(titles, next, () => renameProject(projectId, next));
  }

  function toggleItem(index: number) {
    const key = stage.key;
    const item = live[key]?.checklist[index];
    if (!item) return;
    const done = !item.done;
    saveLive({ stage: key, kind: "item", index, done }, () => setChecklistItem(projectId, key, index, done));
  }

  function addItem(label: string) {
    const key = stage.key;
    setAnnouncement(`${label} added to the list.`);
    saveLive({ stage: key, kind: "add-items", labels: [label] }, () => addChecklistItems(projectId, key, [label]));
  }

  function removeItem(index: number) {
    const key = stage.key;
    const item = live[key]?.checklist[index];
    if (!item) return;
    setAnnouncement(`${item.label} taken off the list.`);
    saveLive({ stage: key, kind: "remove-item", index, label: item.label }, () =>
      removeChecklistItem(projectId, key, index, item.label),
    );
  }

  function toggleDone() {
    const { key, label } = stage;
    const done = !live[key]?.done;
    setAnnouncement(done ? `${label} marked done.` : `${label} marked as not done.`);
    saveLive({ stage: key, kind: "stage", done }, () => setStageDone(projectId, key, done));
  }

  function typeText(key: StageKey, text: string) {
    setTexts((current) => ({ ...current, [key]: { text } }));
  }

  async function saveText(key: StageKey, text: string): Promise<boolean> {
    const result = await attempt(() => saveStageBody(projectId, key, text));
    if (!result.ok) {
      toast({ title: result.error });
      return false;
    }
    // Saved: the page's text takes over once it has caught up (or the Assistant adds to it).
    setTexts((current) => {
      const typed = current[key];
      if (!typed || cleanStageText(typed.text) !== cleanStageText(text)) return current;
      return { ...current, [key]: { text: typed.text, savedOver: savedBodies.current[key] ?? null } };
    });
    return true;
  }

  async function saveTitle(key: StageKey, value: string): Promise<boolean> {
    const result = await attempt(() => saveStageTitle(projectId, key, value));
    if (!result.ok) toast({ title: result.error });
    return result.ok;
  }

  /**
   * "Upload images": each file shows at once from its object URL and saves on its own, with
   * its pixel size and named palette read in the browser first (readImage; a picture whose
   * colors cannot be read in time saves without them, and the Swatchbook fills them in).
   * Files are read side by side but saved one after another in the order chosen (uploadQueue),
   * so the stage keeps that order after a reload and the first file chosen can be the cover.
   * A file the store would refuse (its type, its size) never shows a tile: a toast says why
   * and names it. A save that fails takes its tile away with a toast naming the file, which
   * may land on another page if the student has moved on.
   */
  function addUploads(files: File[]) {
    const key = stage.key;
    const { accepted, refused } = checkChosenFiles(files);
    refused.forEach((group) => toast(refusedToast(group)));
    for (const file of accepted) {
      const upload: PendingUpload = {
        id: crypto.randomUUID(),
        url: URL.createObjectURL(file),
        name: file.name,
        stage: key,
        itemId: null,
      };
      const id = pendingUploads.add(upload);
      const facts = readImage(file);
      const turn = uploadQueue.current;
      const sent = (async () => {
        const form = new FormData();
        form.set("file", file);
        form.set("projectId", projectId);
        form.set("stage", key);
        appendImageFacts(form, await facts);
        await turn;
        const result = await attempt(() => uploadImage(form));
        if (result.ok) {
          // The tile stays until the refreshed props show the saved picture in its place.
          pendingUploads.saved(id, (pending) => ({ ...pending, itemId: result.value.id }));
        } else {
          pendingUploads.failed(id);
          toast({ title: result.error, description: file.name });
        }
      })();
      // The next file waits for this one, whether it saved or not.
      uploadQueue.current = sent.catch(() => undefined);
      inFlight.current.add(sent);
      void sent.finally(() => inFlight.current.delete(sent));
    }
  }

  /** Adds Swatchbook items to a stage (pictures only) or the references, 50 at a time. */
  function addPictures(items: StudioPictureView[], key: StageKey | null) {
    const label = key === null ? "references" : (stages.find((candidate) => candidate.key === key)?.label ?? "this stage");
    const chosen = key === null ? items : items.filter((item) => item.kind === "image");
    if (chosen.length === 0) return;
    void (async () => {
      let added = 0;
      let already = 0;
      for (let start = 0; start < chosen.length; start += PER_ADD) {
        const batch = chosen.slice(start, start + PER_ADD);
        const change: PictureChange = { kind: "add", stage: key, pictures: batch };
        const result = await save(pictured, change, () => addItemsToProject(batch.map((item) => item.id), projectId, key));
        if (!result.ok) return;
        added += result.value.added;
        already += result.value.already;
      }
      if (added === 0 && already > 0) {
        toast({ title: already === 1 ? `Already in ${label}` : `All ${already} are already in ${label}` });
      } else {
        toast({ title: `Added ${added} to ${label}${already > 0 ? `, ${already} already there` : ""}` });
      }
    })();
  }

  function removePicture(item: StudioPictureView, key: StageKey | null) {
    const where = key === null ? "references" : (stages.find((candidate) => candidate.key === key)?.label ?? "this stage");
    setAnnouncement(`${item.label} taken out of ${where}. It stays in your Swatchbook.`);
    void save(pictured, { kind: "remove", stage: key, itemId: item.id }, () => removeItemFromProject(item.id, projectId, key));
  }

  function movePicture(item: StudioPictureView, key: StageKey | null, toIndex: number) {
    setAnnouncement(key === FINAL && toIndex === 0 ? `${item.label} is now the cover image.` : `${item.label} moved to place ${toIndex + 1}.`);
    void save(pictured, { kind: "move", stage: key, itemId: item.id, toIndex }, () => moveItemInProject(item.id, projectId, key, toIndex));
  }

  /** A tray tile let go on the stage panel or the references strip. */
  function dropFromTray(dragged: ItemDragData, target: StageDropData, outcome: StageDropOutcome) {
    if (outcome === "already") {
      toast({ title: `Already in ${target.label}` });
      return;
    }
    if (outcome === "pictures-only") {
      toast({ title: "Pictures go in stages. Notes and links go in references." });
      return;
    }
    const item = view.picker.find((candidate) => candidate.id === dragged.itemId);
    if (item) addPictures([pictureOfItem(item)], target.stage);
  }
  useStageDrops(projectId, dropFromTray);

  function lockPalette() {
    void save(palettes, { kind: "lock", colors: view.moodPalette }, () => lockProjectPalette(projectId)).then((result) => {
      if (result.ok) toast({ title: "Palette saved" });
    });
  }

  function removeColor(color: PaletteColor) {
    setAnnouncement(`${color.name} taken out of the palette.`);
    void save(palettes, { kind: "remove", hex: color.hex }, () => removeProjectPaletteColor(projectId, color.hex));
  }

  function publish() {
    if (missing.length > 0) {
      setBlocked(true);
      return;
    }
    setBlocked(false);
    const update = published;
    void (async () => {
      // A final look still uploading counts here, so it must be saved before the server checks.
      await Promise.allSettled([...inFlight.current]);
      const result = await save(publishing, true, () => publishProject(projectId));
      if (!result.ok) return;
      toast({
        title: update ? "Portfolio page updated" : "Published",
        action: { label: "View page", href: result.value.publicHref },
      });
    })();
  }

  function unpublish() {
    void save(publishing, false, () => unpublishProject(projectId)).then((result) => {
      if (result.ok) toast({ title: "Unpublished" });
    });
  }

  function setFinished(next: boolean) {
    void save(finishing, next, () => setProjectFinished(projectId, next)).then((result) => {
      if (!result.ok) return;
      toast(next ? { title: "Moved to Finished", action: { label: "Open Workbench", href: "/studio/workbench" } } : { title: "Back in progress" });
    });
  }

  function goTo(key: StageKey) {
    select(key);
    // Focus the tab, so the keyboard lands where the work is.
    // The track scrolls itself to the tab; the browser's focus scroll would fight its snapping.
    window.requestAnimationFrame(() => document.getElementById(tabId(key))?.focus({ preventScroll: true }));
  }

  // The stage options (StageMenu).
  function moveStage(direction: "earlier" | "later") {
    const to = stage.position + (direction === "earlier" ? -1 : 1);
    setAnnouncement(`${stage.label} is now stage ${to}.`);
    void edits.move(stage.key, to);
  }

  function skipStage(skipped: boolean) {
    setAnnouncement(
      skipped ? `${stage.label} skipped. It is left out of your progress and your portfolio page.` : `${stage.label} is back.`,
    );
    void edits.skip(stage.key, skipped);
  }

  async function addStageAfter(label: string): Promise<boolean> {
    const key = await edits.add(label, stage.key);
    if (!key) return false;
    select(key);
    setAnnouncement(`${label} added.`);
    return true;
  }

  async function deleteStage(): Promise<boolean> {
    const index = stages.findIndex((candidate) => candidate.key === stage.key);
    const previous = stages[Math.max(0, index - 1)]?.key ?? BRIEF;
    const result = await edits.remove(stage.key);
    if (!result) return false;
    select(previous);
    toast({
      title: `Deleted ${result.label}`,
      description:
        result.movedToReferences > 0
          ? `${result.movedToReferences === 1 ? "Its picture is" : `Its ${result.movedToReferences} pictures are`} in the references now.`
          : undefined,
    });
    return true;
  }

  const stagePictureIds = useMemo(() => new Set(stage.pictures.map((picture) => picture.id)), [stage.pictures]);
  const referenceIds = useMemo(() => new Set(references.map((picture) => picture.id)), [references]);
  const projectIds = useMemo(
    () => new Set([...referenceIds, ...stages.flatMap((candidate) => [...candidate.pictures, ...candidate.links].map((picture) => picture.id))]),
    [referenceIds, stages],
  );

  const stageKey = stage.key;
  const isBrief = stageKey === BRIEF;
  const stageDrop = useStageDrop(stageDropData(projectId, stageKey, stage.label, [...stagePictureIds], true));
  const referencesDrop = stageDropData(projectId, null, "references", [...referenceIds], false);
  const board = (size: "full" | "compact") => (
    <PictureBoard
      size={size}
      pictures={stage.pictures}
      links={stage.links}
      uploads={uploads.filter((upload) => upload.stage === stageKey)}
      onUpload={addUploads}
      onAddFromSwatchbook={openSwatchbook}
      onRemove={(item) => removePicture(item, stageKey)}
      onMove={(item, toIndex) => movePicture(item, stageKey, toIndex)}
      coverFirst={stageKey === FINAL}
    />
  );
  const text = (
    <StageText
      // A field per stage, so its save state and unsaved text never cross stages.
      key={stageKey}
      mode={isBrief ? "brief" : "notes"}
      text={textOf(stageKey)}
      saved={stage.body}
      title={stage.title}
      stageLabel={stage.label}
      assistantNotes={stage.assistantNotes}
      onTextChange={(value) => typeText(stageKey, value)}
      onSave={(value) => saveText(stageKey, value)}
      onSaveTitle={(value) => saveTitle(stageKey, value)}
    />
  );

  const showMissing = blocked && missing.length > 0;
  const dueLine = [
    view.project.dueDate ? `Due ${shortDate(view.project.dueDate)}` : null,
    view.project.lookCount ? `${view.project.lookCount} ${view.project.lookCount === 1 ? "look" : "looks"} planned` : null,
  ].filter((part): part is string => part !== null);

  return (
    <>
      {/* Title and actions share a row once the page is 1024px wide inside its padding (1440
          with the sidebar, as drawn); narrower, the actions sit under the title, so a long
          title keeps its width. */}
      <header className="flex flex-col gap-4 @5xl:flex-row @5xl:items-end">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2.5">
            <Link
              href="/studio/workbench"
              className="touch-target text-14 text-ink-2 transition-colors hover:text-ink"
            >
              Workbench
            </Link>
            {finished ? <Tag variant="outline">Finished</Tag> : null}
          </nav>
          <ProjectTitle title={title} onRename={rename} />
          {view.project.description ? (
            <p className="max-w-[620px] text-15 leading-[1.5] text-ink-2">{view.project.description}</p>
          ) : null}
          {dueLine.length > 0 ? (
            <button
              type="button"
              aria-label={`Edit project details: ${dueLine.join(", ")}`}
              onClick={() => changeSheet("details")}
              className="touch-target cursor-pointer self-start font-mono text-13 text-ink-2 underline decoration-line underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
            >
              {dueLine.join("  |  ")}
            </button>
          ) : null}
        </div>
        {/* "Stages | AI log" over the publish actions, so the title keeps its width. */}
        <div className="flex flex-col items-start gap-3 @5xl:items-end">
          <SegmentedControl
            aria-label="View"
            options={[
              { value: "stages", label: "Stages" },
              { value: "log", label: "AI log" },
            ]}
            value={pageView}
            onValueChange={setPageView}
          />
          <PublishActions
            published={published}
            finished={finished}
            previewHref={view.project.previewHref}
            onPublish={publish}
            onUnpublish={unpublish}
            onDetails={() => changeSheet("details")}
            onEditStages={() => changeSheet("stages")}
            onFinished={setFinished}
            onDelete={() => changeSheet("delete")}
          />
        </div>
      </header>

      {/* Present from the start, so the message is announced when it appears. */}
      <div role="status" className={showMissing ? "-mt-1.5" : "sr-only"}>
        {showMissing ? (
          <div className="flex flex-col gap-3 border border-line bg-card px-4 py-3 md:flex-row md:items-center">
            <p className="flex-1 text-14 text-ink">{missingSentence(missing.map((item) => item.key))}</p>
            <div className="flex flex-wrap gap-2">
              {missing.map((item) => (
                <Button key={item.key} variant="quiet" size="sm" onClick={() => goTo(item.key)}>
                  Go to {item.label}
                </Button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <StageTrack
        stages={stages}
        statuses={statuses}
        progress={progress}
        progressLabel={`${title} progress`}
        selected={stage.key}
        onSelect={select}
        tabId={tabId}
        panelId={panelId}
      />

      <div className="flex flex-col gap-5 xl:min-h-0 xl:flex-1 xl:flex-row">
        {pageView === "log" ? (
          <AiLogPanel projectId={projectId} onOpenAssistant={() => setAssistantOpen(true)} className="xl:flex-1" />
        ) : null}
        {/* Hidden, not unmounted, under the AI log, so text being typed keeps its place. */}
        <div hidden={pageView === "log"} className="contents">
          <StagePanel
            stage={stage}
            status={statuses[stage.key]}
            live={live[stage.key] ?? { done: false, skipped: false, checklist: [] }}
            onToggleItem={toggleItem}
            onToggleDone={toggleDone}
            onAddItem={addItem}
            onRemoveItem={removeItem}
            onRename={(label) => {
              setAnnouncement(`Renamed to ${label}.`);
              void edits.rename(stage.key, label);
            }}
            menu={{
              isFinal: stage.key === FINAL,
              count: stages.length,
              onMove: moveStage,
              onSkip: skipStage,
              onAdd: addStageAfter,
              onDelete: deleteStage,
              onEditAll: () => changeSheet("stages"),
            }}
            toolLinks={stageToolLinks(stage.tools, projectId, { techPackStage: stage.techPackStage, inProgress: toolsOpen })}
            id={panelId}
            tabId={tabId(stage.key)}
            footer={
              <ReferencesStrip
                references={references}
                stage={{ label: stage.label, pictureIds: stagePictureIds }}
                onAddToStage={(item) => addPictures([item], stageKey)}
                onRemove={(item) => removePicture(item, null)}
                onAddFromSwatchbook={openSwatchbook}
                trayOpen={trayMode ? trayOpen : null}
                onCloseTray={closeTray}
                drop={referencesDrop}
              />
            }
            onOpenAssistant={() => setAssistantOpen(true)}
            assistantOpen={assistantOpen}
            dropRef={stageDrop.setNodeRef}
            dropHint={stageDrop.outcome ? dropHint(stageDrop.outcome, stage.label) : null}
            className="xl:flex-1"
          >
            {isBrief ? (
              <>
                {text}
                {board("compact")}
              </>
            ) : stage.techPackStage ? (
              <>
                {text}
                <TechPackPreview techPack={view.techPack} href={view.techPackHref} stageDone={statuses[stage.key] === "done"} />
                {board("compact")}
              </>
            ) : (
              <>
                {text}
                {board("full")}
                {stage.showsPalette ? (
                  <PaletteBlock
                    palette={palette}
                    moodPalette={view.moodPalette}
                    label={`Palette of ${title}`}
                    onLock={lockPalette}
                    onRemoveColor={removeColor}
                  />
                ) : null}
              </>
            )}
          </StagePanel>
        </div>

        <AssistantDrawer
          open={assistantOpen}
          onOpenChange={setAssistantOpen}
          projectId={projectId}
          projectTitle={title}
          stage={{ key: stage.key, label: stage.label }}
          stages={stages.map(({ key, label }) => ({ key, label }))}
        />

        {trayOpen ? (
          <SwatchbookTray
            projectId={projectId}
            onClose={closeTray}
            items={view.picker}
            stage={{ key: stage.key, label: stage.label }}
            inStage={stagePictureIds}
            inReferences={referenceIds}
            inProject={projectIds}
            onAdd={(items, key) => addPictures(items.map(pictureOfItem), key)}
          />
        ) : null}

        <aside
          aria-label="About this project"
          // The capture button floats over the bottom right from lg, so the column ends
          // 96px above the page's bottom edge (72 here plus the page's 24). The Assistant
          // drawer takes this column's place while it is open (Assistant.dc.html).
          className={cx(
            "grid content-start gap-4 md:grid-cols-2 xl:flex xl:w-[320px] xl:shrink-0 xl:flex-col xl:pb-18",
            (assistantOpen || trayOpen) && "xl:hidden",
          )}
        >
          <ProjectSidePanels
            projectId={projectId}
            toolsOpen={toolsOpen}
            publicHref={published ? view.publicHref : null}
            madeFrom={view.madeFrom}
            materials={view.materials}
          />
        </aside>
      </div>

      <SwatchbookPicker
        open={sheet === "picker"}
        onOpenChange={(open) => changeSheet(open ? "picker" : null)}
        items={view.picker}
        stage={{ key: stage.key, label: stage.label }}
        inStage={stagePictureIds}
        inReferences={referenceIds}
        inProject={projectIds}
        onAdd={(items, key) => addPictures(items.map(pictureOfItem), key)}
        accentColor={view.project.color}
      />
      <ProjectDetailsSheet
        open={sheet === "details"}
        onOpenChange={(open) => changeSheet(open ? "details" : null)}
        projectId={projectId}
        details={{
          title,
          description: view.project.description,
          color: view.project.color,
          palette,
          dueDate: view.project.dueDate,
          lookCount: view.project.lookCount,
        }}
      />
      <EditStagesSheet
        open={sheet === "stages"}
        onOpenChange={(open) => changeSheet(open ? "stages" : null)}
        projectTitle={title}
        stages={stages}
        statuses={statuses}
        edits={edits}
        onAdded={select}
      />
      <DeleteProjectSheet
        open={sheet === "delete"}
        onOpenChange={(open) => changeSheet(open ? "delete" : null)}
        projectId={projectId}
        title={title}
        footprint={view.footprint}
        publicPath={view.project.publicPath}
        onFinishInstead={finished ? null : () => setFinished(true)}
      />

      <p role="status" className="sr-only">
        {announcement}
      </p>
    </>
  );
}

function missingSentence(keys: StageKey[]): string {
  const brief = keys.includes(BRIEF);
  const final = keys.includes(FINAL);
  const what = brief && final ? "a brief and a final look" : brief ? "a brief" : "a final look";
  return `Add ${what} before you publish.`;
}

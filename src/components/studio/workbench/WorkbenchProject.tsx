"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  publishProject,
  renameProject,
  saveStageBody,
  setChecklistItem,
  setStageDone,
  unpublishProject,
  uploadImage,
  type ActionResult,
} from "@/app/studio/actions";
import { AiLogPanel } from "@/components/studio/assistant/AiLogPanel";
import { AssistantDrawer } from "@/components/studio/assistant/AssistantDrawer";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { WorkbenchProjectView } from "@/lib/data/studio";
import { appendImageFacts, readImage } from "@/lib/image-prep";
import { SAVE_FAILED } from "@/lib/saving";
import { stageToolLinks } from "@/lib/stage-tools";
import { BriefContent } from "./BriefContent";
import { PictureBoard, type UploadedPicture } from "./PictureBoard";
import { checkChosenFiles, refusedToast } from "./picture-files";
import { ProjectSidePanels } from "./ProjectSidePanels";
import { ProjectTitle } from "./ProjectTitle";
import { PublishActions } from "./PublishActions";
import { ReferencesStrip } from "./ReferencesStrip";
import { StagePanel } from "./StagePanel";
import { StageTrack } from "./StageTrack";
import { TechPackPreview } from "./TechPackPreview";
import {
  applyLiveChange,
  initialLiveStages,
  liveProgress,
  liveStatuses,
  type StageKey,
} from "./stage-state";
import { usePendingChanges } from "./usePendingChanges";

// The Workbench project page (docs/SCREENS.md §6, Workbench.dc.html): the header with the
// editable title and the publish actions, the stage track, the selected stage's panel with
// the references strip, and the right column. Everything the student changes here is saved
// to the local store by the server actions in src/app/studio/actions.ts: the title
// (renameProject), ticks and done stages (setChecklistItem, setStageDone), the brief
// (saveStageBody), pictures uploaded to a stage (uploadImage) and publishing
// (publishProject, unpublishProject). Each change shows at once, laid over the page's props
// while its action runs (usePendingChanges); the action refreshes the page, and the fresh
// props take over. A change the server refuses goes back, and a toast says why.
//
// Layout: at 1440 the stage panel and the 320px right column share the rest of the viewport
// height, as drawn. Below xl the right column moves under the stage panel (two panels to a
// row from md), and on phones everything stacks.

export interface WorkbenchProjectProps {
  view: WorkbenchProjectView;
  initialStage: StageKey;
  /**
   * The portfolio generator and the motion ad can open this project: one in progress. Not a
   * finished project; links to the tools would open another project there.
   */
  toolsOpen: boolean;
}

type Blocked = "publish" | "preview";

/** A picture uploaded to a stage, shown from the chosen file until the saved one arrives. */
interface PendingUpload extends UploadedPicture {
  stage: StageKey;
  /** The saved item's id, once uploadImage has answered. */
  itemId: string | null;
}

const NO_UPLOADS: PendingUpload[] = [];

const addUpload = (current: PendingUpload[], upload: PendingUpload) => [...current, upload];
/** A title or a published state: the latest change wins. */
const latest = <T,>(_saved: T, next: T) => next;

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

export function WorkbenchProject({ view, initialStage, toolsOpen }: WorkbenchProjectProps) {
  const { toast } = useToast();
  const baseId = useId();
  const tabId = (key: StageKey) => `${baseId}-tab-${key}`;
  const panelId = `${baseId}-panel`;
  const projectId = view.project.id;

  // The saved state from the props, with the changes still saving laid over it.
  const titles = usePendingChanges(view.project.title, view, latest<string>);
  const publishing = usePendingChanges(view.project.published, view, latest<boolean>);
  const savedLive = useMemo(() => initialLiveStages(view.stages), [view.stages]);
  const lives = usePendingChanges(savedLive, view, applyLiveChange);
  const pendingUploads = usePendingChanges(NO_UPLOADS, view, addUpload);
  const title = titles.value;
  const published = publishing.value;
  const live = lives.value;
  // An upload leaves the list when it fails, or once the refreshed props show its saved picture.
  const savedIds = useMemo(
    () => new Set(view.stages.flatMap((candidate) => candidate.pictures.map((picture) => picture.id))),
    [view.stages],
  );
  const uploads = pendingUploads.value.filter((upload) => !(upload.itemId && savedIds.has(upload.itemId)));
  // Uploads still on their way: publishing waits for them, so a look on screen is saved first.
  const inFlight = useRef(new Set<Promise<unknown>>());
  const [selected, setSelected] = useState<StageKey>(initialStage);
  // The brief as the student last typed it here (null until they type), so the publish check
  // and a return to the Brief stage see it before its save lands. A failed save keeps it.
  const [briefText, setBriefText] = useState<string | null>(null);
  // What was tried while the brief or a final look was missing, for the message that says so.
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const [announcement, setAnnouncement] = useState("");
  // The Assistant drawer and the "Stages | AI log" switch (docs/SCREENS.md §13, §14).
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [pageView, setPageView] = useState<"stages" | "log">("stages");

  const statuses = useMemo(() => liveStatuses(view.stages, live), [view.stages, live]);
  const progress = useMemo(() => liveProgress(view.stages, live), [view.stages, live]);
  const stage = view.stages.find((candidate) => candidate.key === selected) ?? view.stages[0];
  const savedBrief = view.stages.find((candidate) => candidate.key === BRIEF)?.body ?? null;
  const brief = briefText ?? savedBrief ?? "";

  // What publishing still needs, as the student works: a brief (saved or just typed) and a
  // final look (saved or uploading).
  const missing = view.stages.filter((candidate) => {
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

  function select(key: StageKey) {
    setSelected(key);
    // Keep the stage in the address, so a reload or a shared link opens the same stage.
    // The native history call updates the URL without asking the server for the page again.
    const url = new URL(window.location.href);
    url.searchParams.set("stage", key);
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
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

  function rename(next: string) {
    void save(titles, next, () => renameProject(projectId, next));
  }

  function toggleItem(index: number) {
    const key = stage.key;
    const item = live[key].checklist[index];
    if (!item) return;
    const done = !item.done;
    void save(lives, { stage: key, kind: "item", index, done }, () => setChecklistItem(projectId, key, index, done));
  }

  function toggleDone() {
    const { key, label } = stage;
    const done = !live[key].done;
    setAnnouncement(done ? `${label} marked done.` : `${label} marked as not done.`);
    void save(lives, { stage: key, kind: "stage", done }, () => setStageDone(projectId, key, done));
  }

  async function saveBrief(text: string): Promise<boolean> {
    const result = await attempt(() => saveStageBody(projectId, BRIEF, text));
    if (!result.ok) toast({ title: result.error });
    return result.ok;
  }

  /**
   * "Upload images": each file shows at once from its object URL and saves on its own, with
   * its pixel size and named palette read in the browser first (readImage; a picture whose
   * colors cannot be read in time saves without them, and the Swatchbook fills them in).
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
      const sent = (async () => {
        const form = new FormData();
        form.set("file", file);
        form.set("projectId", projectId);
        form.set("stage", key);
        appendImageFacts(form, await readImage(file));
        const result = await attempt(() => uploadImage(form));
        if (result.ok) {
          // The tile stays until the refreshed props show the saved picture in its place.
          pendingUploads.saved(id, (pending) => ({ ...pending, itemId: result.value.id }));
        } else {
          pendingUploads.failed(id);
          toast({ title: result.error, description: file.name });
        }
      })();
      inFlight.current.add(sent);
      void sent.finally(() => inFlight.current.delete(sent));
    }
  }

  // The project's public page, once it is published (here, or before this page opened).
  const publicHref = published ? view.publicHref : null;
  const generatorHref = toolsOpen
    ? `/studio/tools/portfolio-generator?project=${encodeURIComponent(projectId)}`
    : null;
  // Preview: the public page when there is one, else the generator for a project in progress.
  // A finished project that is not published has neither, and its button says why.
  const previewHref = publicHref ?? generatorHref;

  function publish() {
    if (missing.length > 0) {
      setBlocked("publish");
      return;
    }
    setBlocked(null);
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

  /**
   * "Preview portfolio page" where there is no page to preview: a finished project that is
   * not published (the generator opens projects in progress only).
   */
  function preview() {
    if (missing.length > 0) {
      setBlocked("preview");
      return;
    }
    setBlocked(null);
    toast({
      title: "Previewing a finished project is coming soon",
      description: "The portfolio generator opens projects in progress. Publish this one to see its page.",
    });
  }

  function unpublish() {
    void save(publishing, false, () => unpublishProject(projectId)).then((result) => {
      if (result.ok) toast({ title: "Unpublished" });
    });
  }

  function goTo(key: StageKey) {
    select(key);
    // Focus the tab, so the keyboard lands where the work is.
    // The track scrolls itself to the tab; the browser's focus scroll would fight its snapping.
    window.requestAnimationFrame(() => document.getElementById(tabId(key))?.focus({ preventScroll: true }));
  }

  const showMissing = blocked !== null && missing.length > 0;

  return (
    <>
      {/* Title and actions share a row once the page is 1024px wide inside its padding (1440
          with the sidebar, as drawn); narrower, the actions sit under the title, so a long
          title keeps its width. */}
      <header className="flex flex-col gap-4 @5xl:flex-row @5xl:items-end">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <nav aria-label="Breadcrumb">
            <Link
              href="/studio/workbench"
              className="touch-target text-14 text-ink-2 transition-colors hover:text-ink"
            >
              Workbench
            </Link>
          </nav>
          <ProjectTitle title={title} onRename={rename} />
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
            previewHref={previewHref}
            onPreview={preview}
            onPublish={publish}
            onUnpublish={unpublish}
          />
        </div>
      </header>

      {/* Present from the start, so the message is announced when it appears. */}
      <div role="status" className={showMissing ? "-mt-1.5" : "sr-only"}>
        {showMissing ? (
          <div className="flex flex-col gap-3 border border-line bg-card px-4 py-3 md:flex-row md:items-center">
            <p className="flex-1 text-14 text-ink">
              {missingSentence(missing.map((item) => item.key), blocked ?? "publish")}
            </p>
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
        stages={view.stages}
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
        {/* Hidden, not unmounted, under the AI log, so a brief being typed keeps its text. */}
        <div hidden={pageView === "log"} className="contents">
        <StagePanel
          stage={stage}
          status={statuses[stage.key]}
          live={live[stage.key]}
          onToggleItem={toggleItem}
          onToggleDone={toggleDone}
          toolLinks={stageToolLinks(stage.tools, projectId, { techPackStage: stage.techPackStage, inProgress: toolsOpen })}
          id={panelId}
          tabId={tabId(stage.key)}
          footer={<ReferencesStrip references={view.references} />}
          onOpenAssistant={() => setAssistantOpen(true)}
          assistantOpen={assistantOpen}
          className="xl:flex-1"
        >
          {stage.techPackStage ? (
            <TechPackPreview
              techPack={view.techPack}
              href={view.techPackHref}
              stageDone={statuses[stage.key] === "done"}
            />
          ) : stage.key === BRIEF ? (
            <BriefContent text={brief} saved={savedBrief} onTextChange={setBriefText} onSave={saveBrief} />
          ) : (
            <PictureBoard
              pictures={stage.pictures}
              uploads={uploads.filter((upload) => upload.stage === stage.key)}
              onUpload={addUploads}
              palette={stage.showsPalette ? view.project.palette : null}
              paletteLabel={`Palette of ${title}`}
              heroFirst={stage.key === FINAL}
            />
          )}
        </StagePanel>
        </div>

        <AssistantDrawer
          open={assistantOpen}
          onOpenChange={setAssistantOpen}
          projectId={projectId}
          projectTitle={title}
          stage={{ key: stage.key, label: stage.label }}
          stages={view.stages.map(({ key, label }) => ({ key, label }))}
        />

        <aside
          aria-label="About this project"
          // The capture button floats over the bottom right from lg, so the column ends
          // 96px above the page's bottom edge (72 here plus the page's 24). The Assistant
          // drawer takes this column's place while it is open (Assistant.dc.html).
          className={cx(
            "grid content-start gap-4 md:grid-cols-2 xl:flex xl:w-[320px] xl:shrink-0 xl:flex-col xl:pb-18",
            assistantOpen && "xl:hidden",
          )}
        >
          <ProjectSidePanels
            projectId={projectId}
            toolsOpen={toolsOpen}
            publicHref={publicHref}
            madeFrom={view.madeFrom}
            materials={view.materials}
          />
        </aside>
      </div>

      <p role="status" className="sr-only">
        {announcement}
      </p>
    </>
  );
}

function missingSentence(keys: StageKey[], tried: Blocked): string {
  const brief = keys.includes(BRIEF);
  const final = keys.includes(FINAL);
  const what = brief && final ? "a brief and a final look" : brief ? "a brief" : "a final look";
  return tried === "preview" ? `Add ${what} to preview the page.` : `Add ${what} before you publish.`;
}

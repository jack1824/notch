"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import type { WorkbenchProjectView } from "@/lib/data/studio";
import { BriefContent } from "./BriefContent";
import { PictureBoard, type UploadedPicture } from "./PictureBoard";
import { ProjectSidePanels } from "./ProjectSidePanels";
import { ProjectTitle } from "./ProjectTitle";
import { PublishActions } from "./PublishActions";
import { ReferencesStrip } from "./ReferencesStrip";
import { StagePanel } from "./StagePanel";
import { StageTrack } from "./StageTrack";
import { TechPackPreview } from "./TechPackPreview";
import {
  initialLiveStages,
  liveProgress,
  liveStatuses,
  type LiveStages,
  type StageKey,
} from "./stage-state";

// The Workbench project page (docs/SCREENS.md §6, Workbench.dc.html): the header with the
// editable title and the publish actions, the stage track, the selected stage's panel with
// the references strip, and the right column. Everything the student changes here (the
// title, ticks, done stages, the brief, uploads, published or not) is kept in this
// component's state until the project tables exist.
//
// Layout: at 1440 the stage panel and the 320px right column share the rest of the viewport
// height, as drawn. Below xl the right column moves under the stage panel (two panels to a
// row from md), and on phones everything stacks.

export interface WorkbenchProjectProps {
  view: WorkbenchProjectView;
  initialStage: StageKey;
  /**
   * The portfolio generator and the motion ad can open this project: one in progress. Not a
   * finished project or a draft made with "New project"; links to the tools would open
   * another project there.
   */
  toolsOpen: boolean;
  /** The student's portfolio, for a project whose own page does not exist yet. */
  portfolioHref: string;
}

type Blocked = "publish" | "preview";

/** Stages whose content publishing needs (docs/SCREENS.md §6, Publish). */
const BRIEF: StageKey = "brief";
const FINAL: StageKey = "final";

export function WorkbenchProject({ view, initialStage, toolsOpen, portfolioHref }: WorkbenchProjectProps) {
  const { toast } = useToast();
  const baseId = useId();
  const tabId = (key: StageKey) => `${baseId}-tab-${key}`;
  const panelId = `${baseId}-panel`;

  const [title, setTitle] = useState(view.project.title);
  const [published, setPublished] = useState(view.project.published);
  const [selected, setSelected] = useState<StageKey>(initialStage);
  const [live, setLive] = useState<LiveStages>(() => initialLiveStages(view.stages));
  const [brief, setBrief] = useState("");
  const [uploads, setUploads] = useState<Partial<Record<StageKey, UploadedPicture[]>>>({});
  // What was tried while the brief or a final look was missing, for the message that says so.
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const statuses = useMemo(() => liveStatuses(view.stages, live), [view.stages, live]);
  const progress = useMemo(() => liveProgress(view.stages, live), [view.stages, live]);
  const stage = view.stages.find((candidate) => candidate.key === selected) ?? view.stages[0];

  // What publishing still needs, as the student works: a brief (saved or just written) and
  // a final look (from the data or just uploaded).
  const missing = view.stages.filter((candidate) => {
    if (candidate.key === BRIEF) return !candidate.body && brief.trim().length === 0;
    if (candidate.key === FINAL) return candidate.pictures.length === 0 && (uploads[FINAL]?.length ?? 0) === 0;
    return false;
  });

  // Uploaded pictures are object URLs; let them go when the page closes.
  const urls = useRef<string[]>([]);
  useEffect(() => {
    const list = urls.current;
    return () => list.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function select(key: StageKey) {
    setSelected(key);
    // Keep the stage in the address, so a reload or a shared link opens the same stage.
    // The native history call updates the URL without asking the server for the page again.
    const url = new URL(window.location.href);
    url.searchParams.set("stage", key);
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
  }

  function toggleItem(index: number) {
    setLive((current) => {
      const entry = current[stage.key];
      const checklist = entry.checklist.map((item, i) => (i === index ? { ...item, done: !item.done } : item));
      return { ...current, [stage.key]: { ...entry, checklist } };
    });
  }

  function toggleDone() {
    const done = !live[stage.key].done;
    setLive((current) => ({ ...current, [stage.key]: { ...current[stage.key], done } }));
    setAnnouncement(done ? `${stage.label} marked done.` : `${stage.label} marked as not done.`);
  }

  function addUploads(files: File[]) {
    const added = files.map((file) => {
      const url = URL.createObjectURL(file);
      urls.current.push(url);
      return { id: url, url, name: file.name };
    });
    setUploads((current) => ({ ...current, [stage.key]: [...(current[stage.key] ?? []), ...added] }));
  }

  // Publishing here is kept in this page's state until the project tables exist (M6), so it
  // makes no public page: only a project published in the data has one. Until then the
  // generator shows how the page will look, and a draft, which the tools cannot open, points
  // to the portfolio.
  const publicHref = view.project.published ? view.publicHref : null;
  const generatorHref = toolsOpen
    ? `/studio/tools/portfolio-generator?project=${encodeURIComponent(view.project.id)}`
    : null;
  // A finished project the generator cannot open keeps its public page even when unpublished
  // here; only a draft has nothing to preview yet.
  const previewHref = (published ? publicHref : null) ?? generatorHref ?? publicHref;

  function publish() {
    if (missing.length > 0) {
      setBlocked("publish");
      return;
    }
    setBlocked(null);
    toast({
      title: published ? "Portfolio page updated" : "Published",
      action: publicHref
        ? { label: "View page", href: publicHref }
        : generatorHref
          ? { label: "Preview page", href: generatorHref }
          : { label: "View portfolio", href: portfolioHref },
    });
    setPublished(true);
  }

  /**
   * "Preview portfolio page" where there is no page to preview yet: a draft, or a finished
   * project that was never published (the generator opens projects in progress only).
   */
  function preview() {
    if (missing.length > 0) {
      setBlocked("preview");
      return;
    }
    setBlocked(null);
    toast({
      title: "Previewing this project is coming soon",
      description: "Once projects are saved, the portfolio generator can open any of them.",
    });
  }

  function unpublish() {
    setPublished(false);
    toast({ title: "Unpublished" });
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
          <ProjectTitle title={title} onRename={setTitle} />
        </div>
        <PublishActions
          published={published}
          previewHref={previewHref}
          onPreview={preview}
          onPublish={publish}
          onUnpublish={unpublish}
        />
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
        <StagePanel
          stage={stage}
          status={statuses[stage.key]}
          live={live[stage.key]}
          onToggleItem={toggleItem}
          onToggleDone={toggleDone}
          id={panelId}
          tabId={tabId(stage.key)}
          footer={<ReferencesStrip references={view.references} />}
          className="xl:flex-1"
        >
          {stage.key === "techpack" ? (
            <TechPackPreview
              techPack={view.techPack}
              href={view.techPackHref}
              stageDone={statuses[stage.key] === "done"}
            />
          ) : stage.key === BRIEF ? (
            <BriefContent body={stage.body} draft={brief} onDraftChange={setBrief} />
          ) : (
            <PictureBoard
              pictures={stage.pictures}
              uploads={uploads[stage.key] ?? []}
              onUpload={addUploads}
              palette={stage.key === "moodboard" ? view.project.palette : null}
              paletteLabel={`Palette of ${title}`}
              heroFirst={stage.key === FINAL}
            />
          )}
        </StagePanel>

        <aside
          aria-label="About this project"
          // The capture button floats over the bottom right from lg, so the column ends
          // 96px above the page's bottom edge (72 here plus the page's 24).
          className="grid content-start gap-4 md:grid-cols-2 xl:flex xl:w-[320px] xl:shrink-0 xl:flex-col xl:pb-18"
        >
          <ProjectSidePanels
            projectId={view.project.id}
            toolsOpen={toolsOpen}
            publicHref={publicHref}
            madeFrom={view.madeFrom}
            materials={view.materials}
            collaborators={view.collaborators}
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

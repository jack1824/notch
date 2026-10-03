"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SavedItem } from "@/app/studio/actions";
import { deleteSample, logSample, saveSample } from "@/app/studio/samples/actions";
import { weaveSampleDraft } from "@/app/studio/tools/weave-studio/actions";
import { LG, useMediaQuery, XL } from "@/components/studio/swatchbook/useMediaQuery";
import { usePendingChanges } from "@/components/studio/workbench/usePendingChanges";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import type { SampleLogView, SamplePhotoView } from "@/lib/data/samples";
import { STUDIO_TIME_ZONE } from "@/lib/dates";
import {
  cleanSampleDraft,
  fibreOptions,
  filterSamples,
  projectOptions,
  sampleColorClusters,
  sampleContext,
  sampleCountLabel,
  sampleMeta,
  samplesByYear,
  sampleSpecRows,
  sampleTitle,
  sortSamples,
  techniqueOptions,
  type Sample,
  type SampleDraft,
  type SampleFilter,
  type SampleTechnique,
} from "@/lib/samples";
import { settle } from "@/lib/saving";
import { focusWhenShown } from "../range/focus-after";
import { SampleCard } from "./SampleCard";
import { SampleDetail } from "./SampleDetail";
import { ALL_PROJECTS, NO_PROJECT, SampleFilters } from "./SampleFilters";
import { formOf, newForm, type SampleForm } from "./sample-form";
import { SampleFormSheet } from "./SampleFormSheet";

// The Sample Log (docs/SCREENS.md §17, docs/BRANCH_AI_PLAN.md §4.4, mockup
// docs/mockups/SampleLog.dc.html): every physical sample the student has made, filtered by
// technique, fibre, color and project, the selected one's details beside the grid (in a sheet
// below xl), and the form to log or edit one. The engine (src/lib/samples) gives every word on
// screen that is not the student's: the chips and the count, each card's title and mono facts,
// the detail pane's context line and spec rows, and the form's checks. A library that spans
// more than one year is grouped by year, newest first, for the four-year view.
//
// Saving: the form waits for the answer (a long form is never lost to a failed save), then
// the change shows at once and stays over the page's props until the refreshed ones carry it
// (usePendingChanges, as the Workbench). Deleting asks first, shows at once and comes back
// with a toast if it fails.
//
// From the Weave Draft Studio ("Log a woven sample of this draft"), ?from=weave&draft=<id>
// opens the form with a woven sample of that draft (its name, its density in the notes, its
// project and stage); the address then drops the two, so a reload does not open it again.

export interface SampleLogInitial {
  /** ?project=: a project's samples, and the project new samples go to. */
  project?: string;
  /** ?sample=: the sample to open. */
  sample?: string;
  /** ?new=1: open the form. */
  logNew?: boolean;
}

export interface SampleLogProps {
  view: SampleLogView;
  initial?: SampleLogInitial;
}

type Change = { kind: "upsert"; sample: Sample } | { kind: "delete"; id: string };

function applyChange(samples: Sample[], change: Change): Sample[] {
  if (change.kind === "delete") return samples.filter((sample) => sample.id !== change.id);
  const others = samples.filter((sample) => sample.id !== change.sample.id);
  return sortSamples([...others, change.sample]);
}

interface FormState {
  open: boolean;
  mode: "new" | "edit";
  sampleId: string | null;
  initial: SampleForm;
  /** Remounts the form for each opening, so it starts from `initial`. */
  key: number;
}

const loggedFormat = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: STUDIO_TIME_ZONE,
});

function loggedOn(createdAt: string): string {
  const time = Date.parse(createdAt);
  return Number.isNaN(time) ? "" : loggedFormat.format(time);
}

/** The title the student typed, trimmed, or none. */
const titleOf = (draft: SampleDraft): string | null => draft.title?.trim() || null;

/** A sample's name: the title the student gave it, else the engine's (its photo's title, else technique and fibre). */
function nameOf(sample: Sample, items: Parameters<typeof sampleTitle>[1]): string {
  return sample.title?.trim() || sampleTitle(sample, items);
}

export function SampleLog({ view, initial = {} }: SampleLogProps) {
  const { toast } = useToast();
  const wide = useMediaQuery(XL, true);
  const large = useMediaQuery(LG, true);
  const pending = usePendingChanges(view.samples, view, applyChange);
  const samples = pending.value;

  const [techniques, setTechniques] = useState<SampleTechnique[]>([]);
  const [fibres, setFibres] = useState<string[]>([]);
  const [colorIds, setColorIds] = useState<string[]>([]);
  const [project, setProject] = useState<string>(() =>
    initial.project && view.projects.some((option) => option.id === initial.project) ? initial.project : ALL_PROJECTS,
  );
  const [selectedId, setSelectedId] = useState<string | null>(initial.sample ?? null);
  const [sheetOpen, setSheetOpen] = useState(Boolean(initial.sample));
  const [extraPhotos, setExtraPhotos] = useState<Record<string, SamplePhotoView>>({});
  const [deleting, setDeleting] = useState<Sample | null>(null);
  const logButton = useRef<HTMLButtonElement>(null);

  const photos = useMemo(() => ({ ...view.photos, ...extraPhotos }), [view.photos, extraPhotos]);
  const titles = useMemo(
    () => [...view.photoItems, ...Object.values(extraPhotos).map((photo) => ({ id: photo.id, title: photo.title }))],
    [view.photoItems, extraPhotos],
  );
  const projectsById = useMemo(() => new Map(view.projects.map((option) => [option.id, option])), [view.projects]);

  /** Where a new sample goes: the filtered project, else the lead project with a sampling stage. */
  const newSampleForm = useCallback((): SampleForm => {
    const filtered = projectsById.get(project);
    const lead = filtered ?? view.projects.find((option) => option.active && option.sampleStage !== null) ?? null;
    return newForm({ project_id: lead?.id ?? null, stage: lead?.sampleStage ?? null });
  }, [project, projectsById, view.projects]);

  const [form, setForm] = useState<FormState>(() => ({
    open: Boolean(initial.logNew),
    mode: "new",
    sampleId: null,
    initial: newSampleForm(),
    key: 0,
  }));

  // ?from=weave&draft=<id>: the form, filled from the saved weave draft. Read from the address
  // once, after mount (the page passes only the plain ?project=, ?sample= and ?new=).
  useEffect(() => {
    const url = new URL(window.location.href);
    const draftId = url.searchParams.get("draft");
    if (url.searchParams.get("from") !== "weave" || !draftId) return;
    let live = true;
    void settle(weaveSampleDraft(draftId)).then((result) => {
      if (!live) return;
      url.searchParams.delete("from");
      url.searchParams.delete("draft");
      window.history.replaceState(null, "", url);
      if (!result.ok) {
        toast({ title: result.error });
        return;
      }
      setForm((current) => ({ open: true, mode: "new", sampleId: null, initial: formOf(result.value), key: current.key + 1 }));
    });
    return () => {
      live = false;
    };
  }, [toast]);

  // The filter row's options and the shown samples, all from the engine.
  const techniqueChips = useMemo(() => techniqueOptions(samples), [samples]);
  const fibreChips = useMemo(() => fibreOptions(samples), [samples]);
  const clusters = useMemo(() => sampleColorClusters(samples, view.photoItems), [samples, view.photoItems]);
  const projectChoices = useMemo(() => projectOptions(samples, view.projects), [samples, view.projects]);
  const filter: SampleFilter = useMemo(
    () => ({
      techniques,
      fibres,
      colors: clusters.filter((cluster) => colorIds.includes(cluster.id)),
      projects: project === ALL_PROJECTS ? [] : [project === NO_PROJECT ? null : project],
      tags: [],
    }),
    [techniques, fibres, clusters, colorIds, project],
  );
  const shown = useMemo(() => filterSamples(samples, filter, view.photoItems), [samples, filter, view.photoItems]);
  const years = useMemo(() => samplesByYear(shown), [shown]);
  const selected = samples.find((sample) => sample.id === selectedId) ?? (wide ? (shown[0] ?? null) : null);

  const toggle = <T,>(list: readonly T[], value: T) =>
    list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];

  function clearFilters() {
    setTechniques([]);
    setFibres([]);
    setColorIds([]);
    setProject(ALL_PROJECTS);
  }

  function select(sample: Sample) {
    setSelectedId(sample.id);
    if (!wide) setSheetOpen(true);
  }

  function openNew() {
    setForm((current) => ({ open: true, mode: "new", sampleId: null, initial: newSampleForm(), key: current.key + 1 }));
  }

  function openEdit(sample: Sample) {
    setSheetOpen(false);
    setForm((current) => ({ open: true, mode: "edit", sampleId: sample.id, initial: formOf(sample), key: current.key + 1 }));
  }

  async function submit(draft: SampleDraft): Promise<string | null> {
    const clean = cleanSampleDraft(draft);
    if (form.mode === "new") {
      const result = await settle(logSample(draft));
      if (!result.ok) return result.error;
      const sample: Sample = { ...clean, title: titleOf(draft), id: result.value.id, owner_id: "", created_at: new Date().toISOString() };
      pending.saved(pending.add({ kind: "upsert", sample }));
      // A new sample hidden by the filters would look lost: show everything.
      if (filterSamples([sample], filter, view.photoItems).length === 0) clearFilters();
      setSelectedId(sample.id);
      setForm((current) => ({ ...current, open: false }));
      toast({ title: "Sample logged" });
      return null;
    }
    const existing = samples.find((sample) => sample.id === form.sampleId);
    if (!existing) return "That sample is not in your Studio.";
    const result = await settle(saveSample(existing.id, draft));
    if (!result.ok) return result.error;
    pending.saved(pending.add({ kind: "upsert", sample: { ...existing, ...clean, title: titleOf(draft) } }));
    setForm((current) => ({ ...current, open: false }));
    toast({ title: "Sample saved" });
    return null;
  }

  async function confirmDelete() {
    const sample = deleting;
    setDeleting(null);
    if (!sample) return;
    setSheetOpen(false);
    // The sample after it in the grid (else the one before) takes its place and the focus,
    // so the keyboard stays where the student was.
    const at = shown.findIndex((candidate) => candidate.id === sample.id);
    const rest = shown.filter((candidate) => candidate.id !== sample.id);
    const next = rest.length > 0 ? rest[Math.min(Math.max(at, 0), rest.length - 1)] : null;
    const id = pending.add({ kind: "delete", id: sample.id });
    // On phones the details sheet closes; from xl the pane shows the next sample.
    if (selectedId === sample.id) setSelectedId(wide ? (next?.id ?? null) : null);
    // Once the confirm has closed: focusing the page while it is still aria-hidden behind the
    // closing sheet would be blocked.
    focusWhenShown(() =>
      next ? document.querySelector<HTMLElement>(`[data-sample="${CSS.escape(next.id)}"]`) : logButton.current,
    );
    const result = await settle(deleteSample(sample.id));
    if (result.ok) {
      pending.saved(id);
      toast({ title: "Sample deleted", description: "Its photos stay in your Swatchbook." });
    } else {
      pending.failed(id);
      toast({ title: result.error });
    }
  }

  function onUploaded(item: SavedItem) {
    setExtraPhotos((current) => ({
      ...current,
      [item.id]: {
        id: item.id,
        src: item.imageSrc,
        color: item.palette[0]?.hex ?? "#E6E8E1",
        title: null,
        alt: null,
        width: item.width,
        height: item.height,
      },
    }));
  }

  const detailOf = (sample: Sample, showHeading: boolean) => {
    const owner = sample.project_id ? projectsById.get(sample.project_id) : undefined;
    const stage = owner?.stages.find((candidate) => candidate.key === sample.stage)?.label ?? null;
    return (
      <SampleDetail
        // A new sample's details are a new pane, so focus never stays on a button of the one
        // deleted (it would land on the next sample's "Delete sample").
        key={sample.id}
        title={nameOf(sample, titles)}
        context={sampleContext(owner, stage)}
        specs={sampleSpecRows(sample)}
        photos={sample.photo_item_ids.map((id) => photos[id]).filter((photo): photo is SamplePhotoView => photo !== undefined)}
        washTest={sample.wash_test}
        notes={sample.notes}
        tags={sample.tags}
        loggedOn={loggedOn(sample.created_at)}
        showHeading={showHeading}
        onEdit={() => openEdit(sample)}
        onDelete={() => setDeleting(sample)}
        className="flex-1"
      />
    );
  };

  const empty = samples.length === 0;

  return (
    <div className="flex flex-col lg:h-dvh">
      <header className="flex flex-wrap items-center gap-3 px-4 pt-5 pb-3.5 sm:px-7 lg:flex-nowrap lg:pt-5.5">
        <div className="flex min-w-0 basis-full flex-col gap-1 sm:flex-1 sm:basis-auto">
          <span className="text-13 text-ink-2">Every physical sample you&apos;ve made, since first year</span>
          <h1 className="font-serif text-40 leading-none">Sample Log</h1>
        </div>
        <Button ref={logButton} variant="primary" size="md" className="max-sm:w-full" onClick={openNew}>
          Log a sample
        </Button>
      </header>

      {empty ? (
        <div className="flex flex-1 border-t border-line px-4 py-5 sm:px-7">
          <div className="flex min-h-[420px] flex-1 items-center justify-center border border-line bg-canvas p-8 pattern-dots">
            <div className="flex max-w-[440px] flex-col items-center gap-5 text-center">
              <p className="text-18 leading-normal text-ink-2">
                Log your first sample. Note the fibre, the dye and how it washed, and it joins a library you keep for four years.
              </p>
              <Button variant="primary" size="md" onClick={openNew}>
                Log a sample
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <SampleFilters
            techniques={techniqueChips}
            fibres={fibreChips}
            clusters={clusters}
            projects={projectChoices}
            activeTechniques={techniques}
            activeFibres={fibres}
            activeColorIds={colorIds}
            project={project}
            countLabel={sampleCountLabel(shown.length, samples.length)}
            shown={shown.length}
            onAllTechniques={() => setTechniques([])}
            onToggleTechnique={(technique) => setTechniques((current) => toggle(current, technique))}
            onToggleFibre={(fibre) => setFibres((current) => toggle(current, fibre))}
            onToggleColor={(id) => setColorIds((current) => toggle(current, id))}
            onProject={setProject}
            onClear={clearFilters}
          />
          <div className="flex flex-col lg:min-h-0 lg:flex-1 lg:flex-row">
            <div className="min-w-0 px-4 py-5 sm:px-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:py-5">
              {shown.length === 0 ? (
                <div className="flex min-h-[320px] items-center justify-center border border-line bg-canvas p-8 pattern-dots">
                  <div className="flex max-w-[400px] flex-col items-center gap-4 text-center">
                    <p className="text-16 text-ink-2">No samples match these filters.</p>
                    <Button variant="outline" size="md" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-6">
                  {years.map((year) => (
                    <section
                      key={year.year}
                      aria-label={years.length > 1 ? year.year : "Samples"}
                      className="flex flex-col gap-3"
                    >
                      {years.length > 1 ? <h2 className="text-14 font-semibold text-ink">{year.year}</h2> : null}
                      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
                        {year.samples.map((sample) => (
                          <SampleCard
                            key={sample.id}
                            id={sample.id}
                            title={nameOf(sample, titles)}
                            meta={sampleMeta(sample)}
                            photo={sample.photo_item_ids.length > 0 ? (photos[sample.photo_item_ids[0]] ?? null) : null}
                            selected={selected?.id === sample.id}
                            onSelect={() => select(sample)}
                          />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </div>
            {wide ? (
              <aside
                aria-label="Sample details"
                className="flex w-[340px] shrink-0 flex-col overflow-y-auto border-l border-line bg-card p-5"
              >
                {selected ? detailOf(selected, true) : <p className="text-14 text-ink-2">Pick a sample to see its details.</p>}
              </aside>
            ) : null}
          </div>
        </>
      )}

      {!wide && selected ? (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen} size={large ? "md" : "sm"} title={nameOf(selected, titles)}>
          <div className="flex shrink-0 flex-col">{detailOf(selected, false)}</div>
        </Sheet>
      ) : null}

      <SampleFormSheet
        key={form.key}
        open={form.open}
        onOpenChange={(open) => setForm((current) => ({ ...current, open }))}
        mode={form.mode}
        initial={form.initial}
        projects={view.projects}
        photos={photos}
        pictures={view.pictures}
        onSubmit={submit}
        onUploaded={onUploaded}
        onUploadFailed={(message) => toast({ title: message })}
      />

      <Sheet
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this sample?"
        description="It leaves your Sample Log. Its photos stay in your Swatchbook."
      >
        <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row-reverse sm:justify-start">
          <Button variant="dark" size="md" onClick={() => void confirmDelete()}>
            Delete sample
          </Button>
          <Button variant="outline" size="md" onClick={() => setDeleting(null)}>
            Keep it
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

"use client";

import { RotateCcw, Scissors } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ComponentProps } from "react";
import { uploadImage } from "@/app/studio/actions";
import { Button } from "@/components/ui/Button";
import { GarmentPlaceholder } from "@/components/ui/GarmentPlaceholder";
import { Tape } from "@/components/ui/Tape";
import { useToast } from "@/components/ui/Toast";
import { downloadMegabytes } from "@/lib/cutout/assets";
import { jobShare } from "@/lib/cutout/progress";
import { cx } from "@/lib/cx";
import type { StudioPictureView, StudioProjectRef, ToolProjectView } from "@/lib/data/studio";
import { appendImageFacts, readImage } from "@/lib/image-prep";
import { settle } from "@/lib/saving";
import type { UUID } from "@/lib/types";
import { ProjectSwitcher } from "../ProjectSwitcher";
import { useCutouts, type CutoutJobState, type CutoutTarget } from "../swatchbook/useCutouts";
import { checkChosenFiles, pictureName, refusedToast } from "../workbench/picture-files";
import { cutoutStatusText, type CutoutLastRun } from "./cutout-status";
import { GeneratorFileTile } from "./GeneratorFileTile";

// The generator's left pane, "Your files" (Generator.dc.html:30-39): the project switcher,
// the project's pictures, the palette pulled from them and "Add photos or sketches". Each
// photo the student adds is saved to the Swatchbook and the project's references
// (uploadImage in src/app/studio/actions.ts, one call per photo). A file the store would
// refuse (its type, its size) never shows a tile or joins the count: a toast names it at once.
// The rest show as tiles straight away (an object URL, released when the pane goes), give way
// to the stored picture when the page's files come back with it, and leave with a toast if
// they could not be saved. Stored pictures sit on paper-2, never their own first color: a
// background-removed cut-out would vanish into it.
//
// Background removal (docs/plans/round3/m7.md, B3; SCREENS.md §8): the stored photos are
// toggles; "Remove backgrounds" cuts the selected ones out in this browser, one after another
// (useCutouts, the Swatchbook's hook, on the worker in src/lib/cutout), each tile showing its
// progress on a tape bar, and saves each cut-out (saveCutout) as it finishes. "Restore
// backgrounds" takes the selected cut-outs away (restoreBackground). The preview, the PDF and
// the public pages then show the cut-outs. The status line counts it all (cutout-status.ts).

const GENERATOR_HREF = "/studio/tools/portfolio-generator";

interface AddedFile {
  key: number;
  url: string;
  name: string;
  /** The saved item, once uploadImage answers. */
  itemId: UUID | null;
}

/**
 * Saves one chosen photo (already checked with checkChosenFiles) to the project's references,
 * with its pixel size and named palette read in the browser (readImage; a photo whose colors
 * cannot be read in time saves without them, and the Swatchbook fills them in).
 */
async function upload(file: File, projectId: UUID) {
  const form = new FormData();
  form.set("file", file);
  form.set("source", "upload");
  form.set("projectId", projectId);
  appendImageFacts(form, await readImage(file));
  return settle(uploadImage(form));
}

export interface GeneratorFilesProps extends ComponentProps<"aside"> {
  project: ToolProjectView;
  projects: StudioProjectRef[];
  files: StudioPictureView[];
  /** The final look, drawn with its garment flat. */
  heroId: UUID | null;
}

/** A stored photo, as the cut-out hook takes it. */
interface PhotoTarget extends CutoutTarget {
  file: StudioPictureView & { src: string };
}

function isPhoto(file: StudioPictureView): file is StudioPictureView & { src: string } {
  return file.src !== null;
}

/** Whether a job is still going (a failure has ended it). */
function isActive(job: CutoutJobState | undefined): job is Exclude<CutoutJobState, { phase: "failed" }> {
  return job !== undefined && job.phase !== "failed";
}

/** Re-renders every 250ms while `on`, for the tape that eases along while the model runs. */
function useTicker(on: boolean): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!on) return;
    const tick = () => setNow(performance.now());
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [on]);
  return now;
}

function megabytes(bytes: number): number {
  return Math.max(0, Math.round(bytes / 1_000_000));
}

export function GeneratorFiles({ project, projects, files, heroId, className, ...props }: GeneratorFilesProps) {
  const { toast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [added, setAdded] = useState<AddedFile[]>([]);
  const nextKey = useRef(0);
  const urls = useRef<string[]>([]);

  // Release every object URL still held when the pane unmounts (the page, or a switch to
  // another project, which remounts the generator).
  useEffect(() => {
    const held = urls;
    return () => held.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  /** Lets a photo's object URL go once nothing shows it. */
  function release(url: string) {
    if (!urls.current.includes(url)) return;
    URL.revokeObjectURL(url);
    urls.current = urls.current.filter((held) => held !== url);
  }

  // A photo whose stored picture has arrived no longer shows from its file: release it.
  useEffect(() => {
    const stored = new Set(files.map((file) => file.id));
    added.forEach((entry) => {
      if (entry.itemId && stored.has(entry.itemId)) release(entry.url);
    });
  }, [files, added]);

  async function addFiles(event: ChangeEvent<HTMLInputElement>) {
    // Every chosen file is checked before any tile shows, so a refused one (the picker's "All
    // files" lets a PDF through) is never counted and is named in a toast right away.
    const { accepted: chosen, refused } = checkChosenFiles(Array.from(event.target.files ?? []));
    // Let the same file be chosen again.
    event.target.value = "";
    refused.forEach((group) => toast(refusedToast(group)));
    if (chosen.length === 0) return;
    const next: AddedFile[] = chosen.map((file) => ({
      key: nextKey.current++,
      url: URL.createObjectURL(file),
      name: file.name,
      itemId: null,
    }));
    urls.current.push(...next.map((file) => file.url));
    setAdded((list) => [...list, ...next]);
    // One at a time, so they join the references in the order chosen.
    for (const [index, file] of chosen.entries()) {
      const { key, url } = next[index];
      const result = await upload(file, project.id);
      if (result.ok) {
        const itemId = result.value.id;
        setAdded((list) => list.map((entry) => (entry.key === key ? { ...entry, itemId } : entry)));
      } else {
        setAdded((list) => list.filter((entry) => entry.key !== key));
        release(url);
        toast({ title: result.error, description: file.name });
      }
    }
  }

  // An added photo gives way to its stored picture once the page's files include it.
  const fileIds = new Set(files.map((file) => file.id));
  const waiting = added.filter((entry) => !(entry.itemId && fileIds.has(entry.itemId)));
  const shortTitle = project.title.split(",")[0].trim();
  const count = files.length + waiting.length;

  // --- Background removal ---------------------------------------------------------------
  const photos = useMemo(
    () => files.filter(isPhoto).map((file): PhotoTarget => ({ id: file.id, imageSrc: file.src, cutoutSrc: file.cutoutSrc, file })),
    [files],
  );
  const photoById = new Map(photos.map((photo) => [photo.id, photo]));
  const cutouts = useCutouts(photos, { nameOf: (photo) => pictureName(photo.file), announce: false });
  const [chosen, setChosen] = useState<string[]>([]);
  // The run going now (the photos in it, in order), and the one that just ended.
  const [run, setRun] = useState<{ kind: "remove" | "restore"; ids: string[] } | null>(null);
  const [last, setLast] = useState<CutoutLastRun | null>(null);

  const selected = photos.filter((photo) => chosen.includes(photo.id));
  const runPhotos = run ? photos.filter((photo) => run.ids.includes(photo.id)) : [];
  const finished = runPhotos.filter((photo) => !isActive(cutouts.jobOf(photo.id)));
  // A run ends when every photo in it has (a photo that left the files counts as ended).
  if (run && finished.length === runPhotos.length) {
    const changed = runPhotos.filter((photo) => (cutouts.cutoutOf(photo) !== null) === (run.kind === "remove")).length;
    setRun(null);
    setLast({ kind: run.kind, total: run.ids.length, changed });
    setChosen((current) => current.filter((id) => !run.ids.includes(id)));
  }
  const running = run !== null;
  const jobs = runPhotos.map((photo) => cutouts.jobOf(photo.id));
  // The tool's load is news for every photo waiting on it; once one is being worked on, the
  // tool is in and the rest are only queued.
  const working = jobs.some((job) => job?.phase === "step" || job?.phase === "saving");
  const loading = working ? undefined : jobs.find((job) => job?.phase === "model");
  const now = useTicker(jobs.some((job) => job?.phase === "step"));
  const cutCount = photos.filter((photo) => cutouts.cutoutOf(photo) !== null).length;
  const toRemove = selected.filter((photo) => cutouts.cutoutOf(photo) === null);
  const toRestore = selected.filter((photo) => cutouts.cutoutOf(photo) !== null);

  function progressOf(photo: PhotoTarget) {
    if (!running || !run.ids.includes(photo.id)) return null;
    const job = cutouts.jobOf(photo.id);
    if (!isActive(job)) return null;
    switch (job.phase) {
      case "queued":
      case "model":
        return { phase: "queued" as const };
      case "step":
        return { phase: "working" as const, share: jobShare(job.step, now - job.at, cutouts.expectedMs) };
      case "saving":
        return { phase: "working" as const, share: jobShare("saving") };
      case "restoring":
        return { phase: "working" as const, share: 0.5 };
    }
  }

  function toggle(id: string) {
    setLast(null);
    setChosen((current) => (current.includes(id) ? current.filter((candidate) => candidate !== id) : [...current, id]));
  }

  function removeBackgrounds() {
    if (running || toRemove.length === 0) return;
    setLast(null);
    setRun({ kind: "remove", ids: toRemove.map((photo) => photo.id) });
    // The client queues them: the worker takes one photo at a time, in this order.
    toRemove.forEach((photo) => cutouts.remove(photo));
  }

  function restoreBackgrounds() {
    if (running || toRestore.length === 0) return;
    setLast(null);
    setRun({ kind: "restore", ids: toRestore.map((photo) => photo.id) });
    toRestore.forEach((photo) => cutouts.restore(photo));
  }

  function stop() {
    runPhotos.forEach((photo) => cutouts.stop(photo));
  }

  const statusText = [
    cutoutStatusText({
      photos: photos.length,
      cutouts: cutCount,
      selected: running ? 0 : selected.length,
      running: run ? { kind: run.kind, total: run.ids.length, finished: finished.length } : null,
      last,
      unsupported: cutouts.unsupported,
    }),
    project.palette.length > 0 ? "Palette pulled from your images." : null,
  ]
    .filter(Boolean)
    .join(" ");
  const firstTime = !running && selected.length > 0 && !cutouts.ready && !cutouts.unsupported && toRemove.length > 0;

  return (
    <aside aria-label="Your files" className={cx("flex flex-col gap-3", className)} {...props}>
      <ProjectSwitcher projects={projects} value={project} basePath={GENERATOR_HREF} className="shrink-0" />

      <p className="text-14 font-semibold" aria-live="polite">
        {`${shortTitle}, ${count} ${count === 1 ? "file" : "files"}`}
      </p>

      {count > 0 ? (
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-2">
          {files.map((file) => (
            <li key={file.id}>
              {photoById.has(file.id) ? (
                <GeneratorFileTile
                  file={photoById.get(file.id)!.file}
                  cutoutSrc={cutouts.cutoutOf(photoById.get(file.id)!)}
                  selected={chosen.includes(file.id)}
                  progress={progressOf(photoById.get(file.id)!)}
                  locked={running}
                  onToggle={() => toggle(file.id)}
                />
              ) : file.garment ? (
                // The final look with its flat; a sketch scan as the outline only
                // (Swatchbook.dc.html:63).
                <GarmentPlaceholder
                  garment={file.garment}
                  color={file.color}
                  label={pictureName(file)}
                  detail={file.id === heroId}
                  strokeWidth={2.5}
                  className="h-20"
                />
              ) : (
                <div role="img" aria-label={pictureName(file)} className="h-20" style={{ backgroundColor: file.color }} />
              )}
            </li>
          ))}
          {waiting.map((file) => (
            <li key={`added-${file.key}`} className="h-20 bg-paper-2">
              {/* A local object URL, which next/image cannot optimize; sized by its tile. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={file.url} alt={file.name} className="block size-full object-cover" />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-13 text-ink-2">No photos yet. Add your looks and sketches to lay them out.</p>
      )}

      {loading ? (
        <div className="flex flex-col gap-1.5">
          <Tape size="sm" value={loading.bytes > 0 ? Math.min(1, loading.loaded / loading.bytes) : 0} label="Background tool download" />
          <p className="text-13 text-ink-2">
            {loading.cached
              ? "Loading the background tool from this browser."
              : `Downloading the background tool, ${megabytes(loading.loaded)} of ${megabytes(loading.bytes)} MB, once. This browser keeps it for next time.`}
          </p>
        </div>
      ) : null}

      {/* With nothing in the pane, the line above already says to add photos. */}
      {count > 0 ? (
        <p className="text-13 text-ink-2" aria-live="polite">
          {statusText}
        </p>
      ) : null}
      {firstTime ? (
        <p className="text-13 text-ink-2">
          {`Backgrounds are removed in this browser. The first time takes a ${downloadMegabytes(cutouts.model)} MB download.`}
        </p>
      ) : null}

      {project.palette.length > 0 ? (
        <>
          <div aria-hidden="true" className="flex gap-1">
            {project.palette.map((color, index) => (
              <span key={`${index}-${color.hex}`} title={color.name} className="h-6 flex-1" style={{ backgroundColor: color.hex }} />
            ))}
          </div>
          <ul aria-label="Palette" className="sr-only">
            {project.palette.map((color, index) => (
              <li key={`${index}-${color.hex}`}>{color.name}</li>
            ))}
          </ul>
        </>
      ) : null}

      <div className="mt-auto flex shrink-0 flex-col gap-2">
        {running ? (
          <Button variant="outline" size="md" className="w-full" onClick={stop}>
            Stop
          </Button>
        ) : selected.length > 0 ? (
          <>
            {toRemove.length > 0 && !cutouts.unsupported ? (
              <Button variant="outline" size="md" icon={Scissors} className="w-full" onClick={removeBackgrounds}>
                Remove backgrounds
              </Button>
            ) : null}
            {toRestore.length > 0 ? (
              <Button variant="quiet" size="md" icon={RotateCcw} className="w-full" onClick={restoreBackgrounds}>
                Restore backgrounds
              </Button>
            ) : null}
            <Button variant="quiet" size="md" className="w-full" onClick={() => setChosen([])}>
              Clear selection
            </Button>
          </>
        ) : null}
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="h-11 w-full cursor-pointer border border-dashed border-chalk-fixed text-14 text-ink transition-colors hover:bg-paper-2"
        >
          Add photos or sketches
        </button>
      </div>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={addFiles} />
    </aside>
  );
}

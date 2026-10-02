"use client";

import { useId, useRef, type ChangeEvent, type ComponentProps } from "react";
import { ProjectSwitcher } from "@/components/studio/ProjectSwitcher";
import { Button } from "@/components/ui/Button";
import { GarmentFlat } from "@/components/ui/GarmentPlaceholder";
import { strokeOn } from "@/lib/color";
import { cx } from "@/lib/cx";
import type { DepthMap } from "@/lib/depth/client";
import type { StudioProjectRef, ToolProjectView } from "@/lib/data/studio";
import { megabytes } from "@/lib/motion/formats";
import type { MotionAdPhoto } from "@/lib/motion/photos";
import { DepthTile } from "./DepthTile";
import type { ChosenPhoto, SourceStatus } from "./useAdSource";

// The motion ad's source (MotionAd.dc.html:33-39): the project, the photo the ad is made
// from and the depth found in it. The student picks one of the project's stored photos or
// uploads one (it stays in this browser; only the rendered video is saved). A garment flat
// is a drawing with no depth in it, so until a photo is chosen the tile shows the flat and
// the sentence says why a photo is needed. Then the depth tile follows the model: its
// download the first time (size and progress), the measuring, and the depth map itself.
//
// From xl it is the mockup's 240px column. Below xl it is a compact block over the preview:
// the project, then the photo and the depth map as 104 x 96 thumbnails with the sentence beside
// them, and the project's photos and "Upload a photo" under the sentence (under everything on
// phones). One set of elements serves both: a grid places them below xl, a column lists them
// in the mockup's order from xl, so the focus order is the same in both.

const MOTION_AD_HREF = "/studio/tools/motion-ad";

export interface SourcePaneProps extends ComponentProps<"aside"> {
  project: ToolProjectView;
  /** Every active project, for the project switcher. */
  projects: StudioProjectRef[];
  /** The project's stored photos, to pick from. */
  photos: MotionAdPhoto[];
  /** The photo chosen, or null. */
  photo: ChosenPhoto | null;
  status: SourceStatus;
  /** A file that could not be opened, said in place of the sentence until the next choice. */
  problem: string | null;
  /** The depth map, once found. */
  depth: DepthMap | null;
  onChooseFile: (file: File) => void;
  onChooseProjectPhoto: (photo: MotionAdPhoto) => void;
  onRetry: () => void;
  /** While the video renders, the photo cannot change. */
  locked?: boolean;
}

/** The sentence under the depth map for each state; it changes only when the state does, so it can be live. */
function sentenceFor(status: SourceStatus): string {
  switch (status.phase) {
    case "none":
      return "The ad needs a photo of the garment, worn, on a form or on a hanger. A drawn flat has no depth for the camera to move around.";
    case "reading":
      return "Getting ready to find the depth.";
    case "model":
      return status.cached
        ? "Loading the depth model from this browser."
        : `Downloading the depth model, ${megabytes(status.bytes)}, once. This browser keeps it for next time.`;
    case "compute":
      return "Finding the depth in your photo. This takes a few seconds.";
    case "ready":
      return "Lighter means closer. The garment is lifted off the background, so the camera can move around it.";
    case "error":
      return status.message;
  }
}

export function SourcePane({
  project,
  projects,
  photos,
  photo,
  status,
  problem,
  depth,
  onChooseFile,
  onChooseProjectPhoto,
  onRetry,
  locked = false,
  className,
  ...props
}: SourcePaneProps) {
  const input = useRef<HTMLInputElement>(null);
  const photosLabel = useId();

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = Array.from(event.target.files ?? []).find((candidate) => candidate.type.startsWith("image/"));
    if (file) onChooseFile(file);
    // Let the same file be chosen again.
    event.target.value = "";
  }

  const figure = "flex min-w-0 flex-col gap-1.5 xl:gap-3.5";
  const caption = "text-14 font-semibold";
  const tile = "h-24 xl:h-[200px]";
  const hasPhotos = photos.length > 0;
  const shortTitle = project.title.split(",")[0].trim();

  return (
    <aside
      aria-label="Source"
      className={cx(
        "grid grid-cols-[104px_104px_minmax(0,1fr)] content-start gap-x-3 gap-y-3 border-b border-line px-4 py-4",
        "sm:grid-cols-[104px_104px_minmax(0,360px)] sm:gap-x-4 sm:px-5",
        "xl:flex xl:w-[240px] xl:shrink-0 xl:flex-col xl:gap-y-3.5 xl:overflow-y-auto xl:border-r xl:border-b-0 xl:px-5 xl:py-5",
        className,
      )}
      {...props}
    >
      <ProjectSwitcher
        projects={projects}
        value={project}
        basePath={MOTION_AD_HREF}
        className="col-start-1 col-end-4 shrink-0 sm:max-w-[360px] xl:max-w-none"
      />

      <figure className={cx(figure, "col-start-1 row-start-2", hasPhotos ? "sm:row-end-5" : "sm:row-end-4")}>
        <figcaption className={caption}>Your photo</figcaption>
        {/* A photo sits on paper-2 (a background-removed cut-out would vanish into the
            project color); the drawn flat keeps the project color it is drawn on. */}
        <div
          className={cx(tile, "relative flex shrink-0 items-center justify-center overflow-hidden", photo && "bg-paper-2")}
          style={photo ? undefined : { backgroundColor: project.color }}
        >
          {photo ? (
            // A local object URL or a stored file, sized by its tile; next/image adds nothing here.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo.url} alt={photo.name} className="absolute inset-0 size-full object-cover" />
          ) : (
            <GarmentFlat
              garment={project.garment}
              tone={strokeOn(project.color)}
              detail={false}
              strokeWidth={1}
              aria-label={`${project.title}, a drawn flat`}
              // The mockup's 90 x 126 flat at a 1px line; the thumbnail's smaller flat keeps
              // about the same line.
              className="h-[68px] w-[48px] max-xl:[stroke-width:1.8] xl:h-[126px] xl:w-[90px]"
            />
          )}
        </div>
      </figure>

      {hasPhotos ? (
        <div className="col-start-1 col-end-4 row-start-3 flex min-w-0 flex-col gap-2 sm:col-start-3">
          <p id={photosLabel} className="text-13 text-ink-2">
            Photos in {shortTitle}
          </p>
          <ul aria-labelledby={photosLabel} className="flex flex-wrap gap-2">
            {photos.map((stored) => {
              const chosen = photo?.projectPhotoId === stored.id;
              return (
                <li key={stored.id}>
                  <button
                    type="button"
                    aria-pressed={chosen}
                    aria-label={`Make the ad from ${stored.label}`}
                    disabled={locked}
                    onClick={() => onChooseProjectPhoto(stored)}
                    className={cx(
                      "relative block size-11 cursor-pointer overflow-hidden bg-paper-2 transition-shadow disabled:cursor-not-allowed",
                      chosen ? "ring-2 ring-indigo ring-offset-2 ring-offset-paper" : "ring-1 ring-line",
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={stored.src} alt="" className="absolute inset-0 size-full object-cover" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <Button
        variant="quiet"
        size="sm"
        disabled={locked}
        onClick={() => input.current?.click()}
        className={cx(
          "col-start-1 col-end-4 shrink-0 justify-self-start sm:col-start-3 sm:self-end xl:self-start",
          hasPhotos ? "row-start-4" : "row-start-3",
        )}
      >
        {photo ? "Upload another photo" : "Upload a photo"}
      </Button>
      <input ref={input} type="file" accept="image/*" hidden onChange={choose} />

      <figure className={cx(figure, "col-start-2 row-start-2", hasPhotos ? "sm:row-end-5" : "sm:row-end-4")}>
        <figcaption className={caption}>Depth we found</figcaption>
        <DepthTile status={status} depth={depth} className={cx(tile, "shrink-0")} />
      </figure>

      <div className="col-start-3 row-start-2 flex flex-col items-start gap-2 self-center sm:self-start">
        <p aria-live="polite" className="text-13 leading-normal text-ink-2">
          {problem ?? sentenceFor(status)}
        </p>
        {status.phase === "error" && status.canRetry && !problem ? (
          <Button variant="quiet" size="sm" disabled={locked} onClick={onRetry}>
            Try again
          </Button>
        ) : null}
      </div>
    </aside>
  );
}

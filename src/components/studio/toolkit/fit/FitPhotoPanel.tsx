import { ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import type { FitPhotoView, FittingView } from "@/lib/data/fit";
import type { PhotoView } from "@/lib/fit/types";

// One fitting's photo in the comparison (FitLog.dc.html:51-70): a dark panel with the photo of
// the chosen view (front, side or back), or, until there is one, the garment's outline and a
// way to add it. Under it the fitting's name and, in mono, its date. Photos sit on night, a
// fixed dark surface, so the panel reads the same in either theme.

const OUTLINE = "M34 10 L50 20 L66 10 L86 20 L94 96 L78 98 L73 54 L75 132 L25 132 L27 54 L22 98 L6 96 L14 20 Z";

export interface FitPhotoPanelProps {
  fitting: FittingView;
  view: PhotoView;
  /** Opens the fitting's form at this view's photo. */
  onAddPhoto: (view: PhotoView) => void;
  /**
   * The view to add before this one, or null when this one can be added now: photos are kept
   * front, side, back, in order, so a back photo waits for the side one.
   */
  needsFirst: PhotoView | null;
  className?: string;
}

function altFor(photo: FitPhotoView, fitting: FittingView, view: PhotoView): string {
  return photo.alt ?? `${fitting.name}, ${view}`;
}

export function FitPhotoPanel({ fitting, view, onAddPhoto, needsFirst, className }: FitPhotoPanelProps) {
  const adds = needsFirst ?? view;
  const photo = fitting.photos[view];
  return (
    <figure className={cx("flex min-w-0 flex-col gap-2", className)}>
      <div
        data-surface="dark"
        className="@container relative grid aspect-[4/5] max-h-[560px] w-full place-items-center overflow-hidden bg-night"
      >
        {photo?.src ? (
          // A stored photo, shown whole: a fitting photo is evidence, never cropped.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo.src} alt={altFor(photo, fitting, view)} className="size-full object-contain" />
        ) : photo ? (
          <div role="img" aria-label={altFor(photo, fitting, view)} className="size-full" style={{ backgroundColor: photo.color }} />
        ) : (
          <>
            <svg viewBox="0 0 100 140" aria-hidden="true" className="h-[50%] w-auto -translate-y-[16%] text-indigo">
              <path d={OUTLINE} fill="currentColor" fillOpacity={0.12} stroke="currentColor" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            </svg>
            <div className="absolute inset-x-3 bottom-3 flex flex-col items-start gap-2 sm:inset-x-4 sm:bottom-4">
              <p className="text-13 text-ink-2">{`No ${view} photo yet`}</p>
              {needsFirst ? <p className="text-12 text-ink-2">{`Photos go front, side, back: add the ${needsFirst} photo first.`}</p> : null}
              <Button
                variant="onDarkOutline"
                size="sm"
                icon={ImagePlus}
                onClick={() => onAddPhoto(adds)}
                aria-label={`Add the ${adds} photo of ${fitting.name.toLowerCase()}`}
              >
                <span className="@max-[260px]:hidden">{`Add the ${adds} photo`}</span>
                <span className="hidden @max-[260px]:inline">Add photo</span>
              </Button>
            </div>
          </>
        )}
      </div>
      <figcaption className="flex flex-wrap items-baseline gap-x-2.5 text-14 font-semibold">
        {fitting.name}
        <span className="font-mono text-12 font-normal text-ink-2">{fitting.dateLabel}</span>
      </figcaption>
    </figure>
  );
}

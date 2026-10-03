"use client";

import { Check, Scissors } from "lucide-react";
import Image from "next/image";
import { cx } from "@/lib/cx";
import type { StudioPictureView } from "@/lib/data/studio";
import { pictureName } from "../workbench/picture-files";

// A stored photo in the generator's files pane (docs/plans/round3/m7.md, B3; Generator.dc.html:
// 31-35, 80px tall): a toggle that selects it for "Remove backgrounds" or "Restore
// backgrounds". Selected, it has a 2px indigo ring inside its edge and an indigo check disc at
// the top right (the template picker's selected border, Generator.dc.html:96-98); with a
// cut-out it shows the cut-out whole on paper-2 with a scissors disc at the bottom left. While
// a run works on it, a tape bar along its bottom shows how far it is; queued, it is faded.

export interface GeneratorFileTileProps {
  file: StudioPictureView & { src: string };
  /** The cut-out to show (saved, or fresh from this run), or null for the photo. */
  cutoutSrc: string | null;
  selected: boolean;
  /** In a run: waiting its turn ("queued"), working (`share` 0 to 1), or not in one. */
  progress: { phase: "queued" } | { phase: "working"; share: number } | null;
  /** A run is going: the selection holds still. */
  locked: boolean;
  onToggle: () => void;
}

export function GeneratorFileTile({ file, cutoutSrc, selected, progress, locked, onToggle }: GeneratorFileTileProps) {
  const name = `${pictureName(file)}${cutoutSrc ? ", background removed" : ""}`;
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={name}
      aria-busy={progress ? true : undefined}
      aria-disabled={locked || undefined}
      onClick={() => {
        if (!locked) onToggle();
      }}
      className={cx(
        "relative block h-20 w-full cursor-pointer overflow-hidden bg-paper-2 transition-opacity",
        progress?.phase === "queued" && "opacity-60",
        locked && "cursor-default",
      )}
    >
      {cutoutSrc ? (
        <Image src={cutoutSrc} alt="" fill unoptimized sizes="120px" className="object-contain p-1.5" />
      ) : (
        <Image src={file.src} alt="" fill unoptimized sizes="120px" className="object-cover" />
      )}
      {cutoutSrc ? (
        <span aria-hidden="true" className="absolute bottom-1 left-1 grid size-5 place-items-center rounded-full bg-paper text-ink-2">
          <Scissors size={12} strokeWidth={1.75} />
        </span>
      ) : null}
      {selected ? (
        <>
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 inset-ring-2 inset-ring-indigo" />
          <span aria-hidden="true" className="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-indigo text-on-indigo">
            <Check size={14} strokeWidth={2} />
          </span>
        </>
      ) : null}
      {progress?.phase === "working" ? (
        <span
          aria-hidden="true"
          className="absolute bottom-0 left-0 h-[3px] bg-tape transition-[width] duration-400 ease-notch motion-reduce:transition-none"
          style={{ width: `${Math.round(progress.share * 100)}%` }}
        />
      ) : null}
    </button>
  );
}

"use client";

import Image from "next/image";
import { ImagePlus } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/Button";
import { GarmentPlaceholder } from "@/components/ui/GarmentPlaceholder";
import type { StudioPictureView } from "@/lib/data/studio";
import { cx } from "@/lib/cx";
import type { PaletteColor } from "@/lib/types";
import { needsEdge } from "./stage-state";

// The content of an image stage (Research, Mood board, Sketches, Fabric, Final looks;
// docs/SCREENS.md §6): the stage's pictures as 4:5 tiles, three to a row, each captioned,
// laid on the dotted work canvas the tech pack stage uses (Workbench.dc.html:57), with
// "Upload images" at its bottom right. The canvas fills the content area down to the
// references strip where the stage panel is stretched (from xl), so a stage with a picture
// or two reads as a board with room on it rather than a half-empty panel. A stored picture
// shows its image; the seed's items, which have no file, keep their color tile, or their
// flat when they carry a garment. The mood board also shows the project's named palette.
// Images the student uploads here show straight away from the chosen files while they save
// (uploadImage, run by WorkbenchProject); the saved picture then takes the tile's place.

/** The work canvas, as TechPackPreview draws it. */
const CANVAS = "flex flex-1 flex-col border border-line bg-canvas pattern-dots";

/** A picture being uploaded, shown from the chosen file. */
export interface UploadedPicture {
  id: string;
  /** An object URL for the chosen file (revoked once the saved picture replaces it). */
  url: string;
  name: string;
}

export interface PictureBoardProps {
  pictures: StudioPictureView[];
  uploads: UploadedPicture[];
  /** Every file the student chose, unfiltered: the handler refuses the ones the store would. */
  onUpload: (files: File[]) => void;
  /** The mood board's palette, or null on other stages. */
  palette: PaletteColor[] | null;
  paletteLabel: string;
  /** Final looks: the first picture becomes the project's hero. */
  heroFirst: boolean;
}

export function PictureBoard({
  pictures,
  uploads,
  onUpload,
  palette,
  paletteLabel,
  heroFirst,
}: PictureBoardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const empty = pictures.length === 0 && uploads.length === 0;

  const upload = (
    <Button
      variant="quiet"
      size="sm"
      icon={ImagePlus}
      onClick={() => {
        const input = inputRef.current;
        if (!input) return;
        // Cleared first, so choosing the same file again still counts as a change.
        input.value = "";
        input.click();
      }}
    >
      Upload images
    </Button>
  );

  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* One file input for both the empty zone and the grid, so it stays put when the first
          pictures arrive. */}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        onChange={(event) => {
          // Every chosen file goes on: one the store would refuse (the picker's "All files"
          // lets a PDF through) gets a toast that names it from onUpload, never silence.
          const files = Array.from(event.target.files ?? []);
          if (files.length > 0) onUpload(files);
        }}
      />
      {empty ? (
        <div className={cx(CANVAS, "min-h-60 items-center justify-center gap-3 px-6 py-10 text-center")}>
          <p className="max-w-90 text-14 text-balance text-ink-2">
            Add images from your Swatchbook, or upload them.
          </p>
          {upload}
        </div>
      ) : (
        <div className={cx(CANVAS, "gap-4 p-3.5")}>
          <ul className="grid grid-cols-3 gap-2.5">
            {pictures.map((picture, index) => (
              <li key={picture.id} className="flex min-w-0 flex-col gap-1.5">
                {/* The caption names the picture. A stored photo the student described says
                    what it shows as well; otherwise the tile is decorative. */}
                {picture.src ? (
                  <span className="relative block aspect-[4/5] w-full overflow-hidden bg-paper-2">
                    <Image
                      src={picture.src}
                      alt={tileAlt(picture)}
                      fill
                      unoptimized
                      sizes="200px"
                      className="object-cover"
                    />
                  </span>
                ) : picture.garment ? (
                  <GarmentPlaceholder
                    garment={picture.garment}
                    color={picture.color}
                    // Sketch scans are outline only (Swatchbook.dc.html:63); a final look is a full flat.
                    detail={heroFirst}
                    aria-hidden="true"
                    className={cx(
                      "aspect-[4/5] w-full forced-color-adjust-none",
                      needsEdge(picture.color) && "border border-line",
                    )}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className={cx(
                      "block aspect-[4/5] w-full forced-color-adjust-none",
                      needsEdge(picture.color) && "border border-line",
                    )}
                    style={{ backgroundColor: picture.color }}
                  />
                )}
                <Caption label={picture.label} hero={heroFirst && index === 0} />
              </li>
            ))}
            {uploads.map((file, index) => (
              <li key={file.id} className="flex min-w-0 flex-col gap-1.5">
                <span className="relative block aspect-[4/5] w-full overflow-hidden bg-paper-2">
                  <Image src={file.url} alt="" fill unoptimized sizes="200px" className="object-cover" />
                </span>
                <Caption label={file.name} hero={heroFirst && pictures.length === 0 && index === 0} />
              </li>
            ))}
          </ul>
          <div className="mt-auto flex justify-end">{upload}</div>
        </div>
      )}

      {palette && palette.length > 0 ? (
        // The named palette in one wrapping row (PaletteList's column is for the portfolio's
        // side column): 28px chips with their names in mono, as named-palette labels are.
        <div className="flex flex-col gap-2.5">
          <span aria-hidden="true" className="text-13 text-ink-2">
            Palette
          </span>
          <ul aria-label={paletteLabel} className="flex flex-wrap gap-x-5 gap-y-2.5">
            {palette.map((color) => (
              <li key={`${color.hex}-${color.name}`} className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="size-7 shrink-0 border border-line forced-color-adjust-none"
                  style={{ backgroundColor: color.hex }}
                />
                <span className="font-mono text-12">{color.name}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/**
 * A stored tile's alt: the student's description (StudioPictureView.alt) when it says more
 * than the caption under the tile; "" when the caption already says it (a title, no
 * description) or there is nothing to say, so nothing is read twice.
 */
function tileAlt(picture: StudioPictureView): string {
  return picture.alt && picture.alt !== picture.label.trim() ? picture.alt : "";
}

function Caption({ label, hero }: { label: string; hero: boolean }) {
  return (
    <span className="flex flex-col text-12 leading-[1.35]">
      <span className="line-clamp-2 text-ink-2">{label}</span>
      {hero ? <span className="text-chalk">Hero image</span> : null}
    </span>
  );
}

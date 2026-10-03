"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ExternalLink, ImagePlus, Library, MoreHorizontal, Star, X } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/Button";
import type { StudioPictureView } from "@/lib/data/studio";
import { cx } from "@/lib/cx";
import { pictureName } from "./picture-files";
import { needsEdge } from "./stage-state";
import { WorkbenchMenu } from "./WorkbenchMenu";

// A stage's pictures (docs/SCREENS.md §6; docs/plans/round3/m6.md, B2.3): 4:5 tiles, each
// captioned, on the dotted work canvas the tech pack stage uses (Workbench.dc.html:57), with
// "Add from Swatchbook" and "Upload images" at its bottom right. The full board fills the
// content area down to the references strip where the stage panel is stretched (from xl); the
// compact board (under the brief and the tech pack) is a smaller grid that takes its height.
// A stored picture shows its image; an item without a file is a neutral tile in its color.
//
// Each saved tile has a "..." menu (visible on hover, on focus and on touch screens): "Use as
// cover" on the final stage (the first final look is the portfolio page's cover), move earlier
// or later, open it in the Swatchbook, or take it out of the stage (it stays in the
// Swatchbook). Links and notes linked to the stage (a research "link only" save) show as small
// cards under the grid. Images uploaded here show straight away from the chosen files while
// they save (uploadImage, run by WorkbenchProject); the saved picture then takes the tile's
// place. WorkbenchProject shows every change at once and saves it.

/** The work canvas, as TechPackPreview draws it. */
const CANVAS = "flex border border-line bg-canvas pattern-dots";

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
  /** Links and notes linked to the stage. */
  links?: StudioPictureView[];
  /** Every file the student chose, unfiltered: the handler refuses the ones the store would. */
  onUpload: (files: File[]) => void;
  /** Opens the Swatchbook picker for this stage. */
  onAddFromSwatchbook: () => void;
  onRemove: (item: StudioPictureView) => void;
  onMove: (item: StudioPictureView, toIndex: number) => void;
  /** Final looks: the first picture is the project's cover. */
  coverFirst: boolean;
  /** "compact" under the brief and the tech pack; "full" on the other stages. */
  size?: "full" | "compact";
  className?: string;
}

export function PictureBoard({
  pictures,
  uploads,
  links = [],
  onUpload,
  onAddFromSwatchbook,
  onRemove,
  onMove,
  coverFirst,
  size = "full",
  className,
}: PictureBoardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const empty = pictures.length === 0 && uploads.length === 0;
  const full = size === "full";

  const buttons = (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="quiet" size="sm" icon={Library} onClick={onAddFromSwatchbook}>
        Add from Swatchbook
      </Button>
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
    </div>
  );

  return (
    <div className={cx("flex flex-col gap-3", full && "flex-1", className)}>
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
        <div
          className={cx(
            CANVAS,
            full
              ? "min-h-60 flex-1 flex-col items-center justify-center gap-3 px-6 py-10 text-center"
              : "flex-wrap items-center justify-between gap-3 px-3.5 py-3",
          )}
        >
          <p className="text-14 text-balance text-ink-2">No pictures in this stage.</p>
          {buttons}
        </div>
      ) : (
        <div className={cx(CANVAS, "flex-col gap-4 p-3.5", full && "flex-1")}>
          <ul className={cx("grid gap-2.5", full ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-4 md:grid-cols-6")}>
            {pictures.map((picture, index) => (
              <li key={picture.id} className="group relative flex min-w-0 flex-col gap-1.5">
                {/* The first row is at the top of the stage: loaded with the page, as it can be
                    the largest thing on screen (three across on the full board, six beside the
                    notes). */}
                <Tile picture={picture} eager={index < (full ? 3 : 6)} />
                <Caption label={picture.label} cover={coverFirst && index === 0} compact={!full} />
                <TileMenu
                  picture={picture}
                  index={index}
                  count={pictures.length}
                  coverFirst={coverFirst}
                  onRemove={onRemove}
                  onMove={onMove}
                />
              </li>
            ))}
            {uploads.map((file, index) => (
              <li key={file.id} className="flex min-w-0 flex-col gap-1.5">
                <span className="relative block aspect-[4/5] w-full overflow-hidden bg-paper-2">
                  <Image src={file.url} alt="" fill unoptimized sizes="200px" className="object-cover" />
                </span>
                <Caption label={`${file.name}, saving`} cover={coverFirst && pictures.length === 0 && index === 0} compact={!full} />
              </li>
            ))}
          </ul>
          <div className="mt-auto">{buttons}</div>
        </div>
      )}

      {links.length > 0 ? (
        <ul aria-label="Links and notes in this stage" className="flex flex-wrap gap-2">
          {links.map((link) => (
            <li key={link.id} className="flex max-w-full items-center gap-1 border border-line bg-card py-1 pr-1 pl-3 text-13">
              <Link
                href={`/studio/swatchbook?item=${encodeURIComponent(link.id)}`}
                className="touch-target min-w-0 truncate text-ink underline-offset-2 hover:underline"
              >
                {link.label}
              </Link>
              <button
                type="button"
                aria-label={`Remove ${link.label} from this stage`}
                onClick={() => onRemove(link)}
                className="touch-target grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink"
              >
                <X size={16} strokeWidth={1.75} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Tile({ picture, eager }: { picture: StudioPictureView; eager: boolean }) {
  return picture.src ? (
    <span className="relative block aspect-[4/5] w-full overflow-hidden bg-paper-2">
      <Image
        src={picture.src}
        alt={tileAlt(picture)}
        fill
        unoptimized
        sizes="200px"
        loading={eager ? "eager" : "lazy"}
        className="object-cover"
      />
    </span>
  ) : (
    <span
      aria-hidden="true"
      className={cx("block aspect-[4/5] w-full forced-color-adjust-none", needsEdge(picture.color) && "border border-line")}
      style={{ backgroundColor: picture.color }}
    />
  );
}

interface TileMenuProps {
  picture: StudioPictureView;
  index: number;
  count: number;
  coverFirst: boolean;
  onRemove: (item: StudioPictureView) => void;
  onMove: (item: StudioPictureView, toIndex: number) => void;
}

/** A tile's "..." menu, over its top right corner. */
function TileMenu({ picture, index, count, coverFirst, onRemove, onMove }: TileMenuProps) {
  const name = pictureName(picture);
  return (
    <div className="absolute top-1.5 right-1.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100 has-data-[state=open]:opacity-100">
      <WorkbenchMenu
        trigger={
          <button
            type="button"
            aria-label={`Options for ${name}`}
            className="touch-target grid size-7 cursor-pointer place-items-center rounded-full border border-line bg-card text-ink transition-colors hover:border-chalk"
          >
            <MoreHorizontal size={16} strokeWidth={1.75} aria-hidden />
          </button>
        }
        items={[
          coverFirst && index > 0 && { label: "Use as cover", icon: Star, onSelect: () => onMove(picture, 0) },
          index > 0 && { label: "Move earlier", icon: ArrowLeft, onSelect: () => onMove(picture, index - 1) },
          index < count - 1 && { label: "Move later", icon: ArrowRight, onSelect: () => onMove(picture, index + 1) },
          { label: "Open in Swatchbook", icon: ExternalLink, href: `/studio/swatchbook?item=${encodeURIComponent(picture.id)}` },
          { label: "Remove from this stage", icon: X, onSelect: () => onRemove(picture), separated: true },
        ]}
      />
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

function Caption({ label, cover, compact }: { label: string; cover: boolean; compact: boolean }) {
  return (
    <span className="flex flex-col text-12 leading-[1.35]">
      <span className={cx("text-ink-2", compact ? "line-clamp-1" : "line-clamp-2")}>{label}</span>
      {cover ? <span className="text-chalk">Cover image</span> : null}
    </span>
  );
}

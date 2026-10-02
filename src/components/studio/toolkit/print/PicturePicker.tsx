"use client";

import { Upload } from "lucide-react";
import { useId, useRef, type ChangeEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { cx } from "@/lib/cx";
import type { ToolItemOption } from "@/lib/data/toolkit-common";

// Choosing one of the student's pictures in a tool: the Repeat Maker's "Replace motif"
// (RepeatMaker.dc.html:50) and Print Studio's file. The project's pictures (its stage's first)
// come first, then the rest of the Swatchbook, and an upload. A picture is chosen with one
// tap; the sheet closes and the tool uses it at once. Only pictures with a stored file are
// offered: one without a file has no pixels to repeat or print.

export interface PicturePickerProps {
  title: string;
  description: string;
  uploadLabel: string;
  /** Said when the student has no picture with a file yet. */
  emptyText: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pictures: readonly ToolItemOption[];
  /** The chosen picture's item id. */
  value: string | null;
  /** The project's short name, for the first group; null when there is no project. */
  projectName: string | null;
  onChoose: (picture: ToolItemOption) => void;
  onUpload: (file: File) => void;
  /** While an upload is on its way, another cannot start. */
  uploading?: boolean;
}

export function PicturePicker({
  title,
  description,
  uploadLabel,
  emptyText,
  open,
  onOpenChange,
  pictures,
  value,
  projectName,
  onChoose,
  onUpload,
  uploading = false,
}: PicturePickerProps) {
  const input = useRef<HTMLInputElement>(null);
  const ownId = useId();
  const restId = useId();
  const withFiles = pictures.filter((picture) => picture.src !== null);
  const own = withFiles.filter((picture) => picture.inProject);
  const rest = withFiles.filter((picture) => !picture.inProject);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = Array.from(event.target.files ?? []).find((candidate) => candidate.type.startsWith("image/"));
    if (file) {
      onUpload(file);
      onOpenChange(false);
    }
    event.target.value = "";
  }

  const grid = (list: ToolItemOption[], labelId: string) => (
    <ul aria-labelledby={labelId} className="grid grid-cols-3 gap-3 sm:grid-cols-4">
      {list.map((picture) => {
        const chosen = picture.id === value;
        return (
          <li key={picture.id} className="min-w-0">
            <button
              type="button"
              aria-pressed={chosen}
              onClick={() => {
                onChoose(picture);
                onOpenChange(false);
              }}
              className="group flex w-full cursor-pointer flex-col gap-1.5 text-left"
            >
              <span
                className={cx(
                  "relative block aspect-square w-full overflow-hidden bg-paper-2 transition-shadow",
                  chosen ? "outline-2 outline-ink" : "ring-1 ring-line group-hover:ring-chalk",
                )}
              >
                {/* A stored file of the student's, shown at thumbnail size. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={picture.src ?? ""} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
              </span>
              <span className="line-clamp-2 text-12 leading-snug text-ink-2">{picture.label}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange} size="md" title={title} description={description}>
      <div className="flex flex-col gap-5">
        <Button
          variant="outline"
          size="md"
          icon={Upload}
          disabled={uploading}
          onClick={() => input.current?.click()}
          className="self-start"
        >
          {uploadLabel}
        </Button>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" hidden onChange={choose} />
        {own.length > 0 && projectName ? (
          <section className="flex flex-col gap-2.5">
            <h3 id={ownId} className="text-14 font-semibold">
              In {projectName}
            </h3>
            {grid(own, ownId)}
          </section>
        ) : null}
        {rest.length > 0 ? (
          <section className="flex flex-col gap-2.5">
            <h3 id={restId} className="text-14 font-semibold">
              From your Swatchbook
            </h3>
            {grid(rest, restId)}
          </section>
        ) : null}
        {withFiles.length === 0 ? <p className="text-14 text-ink-2">{emptyText}</p> : null}
      </div>
    </Sheet>
  );
}

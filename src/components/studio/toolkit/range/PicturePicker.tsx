"use client";

import { Check, ImagePlus } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { uploadImage } from "@/app/studio/actions";
import { checkChosenFiles, refusedToast } from "@/components/studio/workbench/picture-files";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { ToolPicture } from "@/lib/data/range";
import { appendImageFacts, readImage } from "@/lib/image-prep";
import { settle } from "@/lib/saving";
import type { StageKey, UUID } from "@/lib/types";

// Picks one of the student's pictures for a tool (a range cell's sketch, a fitting photo, a
// material's swatch), or uploads a new one: the stage's pictures first, then the project's,
// then the Swatchbook's newest (toolPictures). A new photo is saved to the Swatchbook and the
// project's stage (uploadImage in src/app/studio/actions.ts) and chosen at once; it shows from
// its file until the page's pictures bring the stored one.
//
// Each picture is a toggle button (aria-pressed); the chosen one has the 2px ink ring (the
// indigo ring stays for keyboard focus). "None" clears the choice. Pictures without a stored
// file (the seed's) show as their first color.

const FIRST_SHOWN = 11;

export interface PicturePickerProps {
  /** "Sketch", "Front photo", "Swatch": the group's name. */
  label: string;
  pictures: ToolPicture[];
  value: UUID | null;
  /** A picture chosen (null for none); a new upload also gives its local preview, until the page has it. */
  onChange: (id: UUID | null, preview?: string) => void;
  /** Where an upload is saved: the project and its stage. */
  projectId: UUID;
  stage: StageKey;
  /** "Upload a sketch" */
  uploadLabel: string;
  /** Whether "None" is offered. Default true. */
  allowNone?: boolean;
  className?: string;
}

interface Uploaded {
  id: UUID;
  url: string;
  name: string;
}

export function PicturePicker({
  label,
  pictures,
  value,
  onChange,
  projectId,
  stage,
  uploadLabel,
  allowNone = true,
  className,
}: PicturePickerProps) {
  const { toast } = useToast();
  const labelId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState<Uploaded[]>([]);
  const [showAll, setShowAll] = useState(false);
  const urls = useRef<string[]>([]);

  useEffect(() => {
    const held = urls;
    return () => held.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  // A new photo shows from its file until the page's pictures include it.
  const known = new Set(pictures.map((picture) => picture.id));
  const fresh = uploaded.filter((entry) => !known.has(entry.id));
  // The chosen picture always shows, even past the first few.
  const chosenIndex = pictures.findIndex((picture) => picture.id === value);
  const shown = showAll || chosenIndex >= FIRST_SHOWN ? pictures : pictures.slice(0, FIRST_SHOWN);
  const hidden = pictures.length - shown.length;

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const { accepted, refused } = checkChosenFiles(Array.from(event.target.files ?? []));
    event.target.value = "";
    refused.forEach((group) => toast(refusedToast(group)));
    const [file] = accepted;
    if (!file) return;
    setUploading(true);
    const form = new FormData();
    form.set("file", file);
    form.set("source", "upload");
    form.set("projectId", projectId);
    form.set("stage", stage);
    appendImageFacts(form, await readImage(file));
    const result = await settle(uploadImage(form));
    setUploading(false);
    if (!result.ok) {
      toast({ title: result.error, description: file.name });
      return;
    }
    const url = URL.createObjectURL(file);
    urls.current.push(url);
    setUploaded((list) => [...list, { id: result.value.id, url, name: file.name }]);
    onChange(result.value.id, url);
  }

  const tile = "relative size-16 shrink-0 cursor-pointer overflow-hidden bg-paper-2 transition-shadow";
  const ring = (on: boolean) => (on ? "ring-2 ring-ink ring-offset-2 ring-offset-paper" : "hover:ring-1 hover:ring-chalk");

  return (
    <div role="group" aria-labelledby={labelId} className={cx("flex flex-col gap-2", className)}>
      <span id={labelId} className="text-14 font-semibold">
        {label}
      </span>
      <div className="flex flex-wrap gap-2.5">
        {allowNone ? (
          <button
            type="button"
            aria-pressed={value === null}
            onClick={() => onChange(null)}
            className={cx(tile, "grid place-items-center border border-dashed border-line bg-transparent text-12 text-ink-2", ring(value === null))}
          >
            None
          </button>
        ) : null}
        {fresh.map((entry) => (
          <button
            key={entry.id}
            type="button"
            aria-pressed={value === entry.id}
            aria-label={entry.name}
            onClick={() => onChange(entry.id, entry.url)}
            className={cx(tile, ring(value === entry.id))}
          >
            {/* A local object URL, which next/image cannot optimize. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={entry.url} alt="" className="size-full object-cover" />
            {value === entry.id ? <ChosenBadge /> : null}
          </button>
        ))}
        {shown.map((picture) => (
          <button
            key={picture.id}
            type="button"
            aria-pressed={value === picture.id}
            aria-label={picture.alt ?? picture.label}
            title={picture.alt ?? picture.label}
            onClick={() => onChange(picture.id)}
            className={cx(tile, ring(value === picture.id))}
            style={picture.src ? undefined : { backgroundColor: picture.color }}
          >
            {picture.src ? (
              // Stored pictures sit on paper-2, never their own first color (a cut-out would vanish).
              // eslint-disable-next-line @next/next/no-img-element
              <img src={picture.src} alt="" loading="lazy" className="size-full object-cover" />
            ) : null}
            {value === picture.id ? <ChosenBadge /> : null}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button variant="quiet" size="sm" icon={ImagePlus} onClick={() => input.current?.click()} aria-disabled={uploading}>
          {uploading ? "Saving the photo" : uploadLabel}
        </Button>
        {hidden > 0 ? (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="cursor-pointer text-13 font-semibold text-indigo hover:underline touch-target"
          >
            {`Show ${hidden} more`}
          </button>
        ) : null}
        <input ref={input} type="file" accept="image/*" hidden onChange={choose} />
      </div>
    </div>
  );
}

function ChosenBadge() {
  return (
    <span aria-hidden="true" className="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-ink text-on-ink">
      <Check size={12} strokeWidth={2.25} />
    </span>
  );
}

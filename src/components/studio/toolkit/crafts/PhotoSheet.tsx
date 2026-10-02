"use client";

import { Check, ImageUp } from "lucide-react";
import { useId, useRef, useState } from "react";
import { uploadImage } from "@/app/studio/actions";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import { appendImageFacts, readImage } from "@/lib/image-prep";
import { imageProblem, settle } from "@/lib/saving";
import type { Hex } from "@/lib/types";
import { PictureTile } from "./PictureTile";

// Photos for a process step, or the photo of a motif (docs/SCREENS.md §19: "ordered process
// steps with photos and notes; motifs (image, name, meaning)"). The student uploads photos
// from the visit (uploadImage, read in the browser first for size and palette; they also land
// in the Swatchbook and in the project's research stage) or picks pictures already saved, the
// project's first. A step keeps up to `max` photos in the order they were picked; a motif
// keeps one, and picking another replaces it.

export interface PictureOption {
  id: string;
  src: string | null;
  color: Hex;
  alt: string | null;
  label: string;
}

export interface PhotoSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** "many" for a step's photos, "one" for a motif's. */
  mode: "many" | "one";
  selected: readonly string[];
  max: number;
  pictures: readonly PictureOption[];
  onChange: (ids: string[]) => void;
  /** A photo uploaded here, for the page to draw. */
  onUploaded: (picture: PictureOption) => void;
  projectId: string | null;
  stage: string | null;
}

export function PhotoSheet({
  open,
  onOpenChange,
  title,
  mode,
  selected,
  max,
  pictures,
  onChange,
  onUploaded,
  projectId,
  stage,
}: PhotoSheetProps) {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const countId = useId();
  const full = mode === "many" && selected.length >= max;

  function toggle(id: string) {
    if (mode === "one") {
      onChange(selected[0] === id ? [] : [id]);
      return;
    }
    if (selected.includes(id)) onChange(selected.filter((picked) => picked !== id));
    else if (!full) onChange([...selected, id]);
    else toast({ title: `A step keeps ${max} photos at most. Remove one first.` });
  }

  async function upload(files: File[]) {
    const room = mode === "one" ? 1 : Math.max(0, max - selected.length);
    const chosen = files.slice(0, room);
    if (chosen.length === 0) {
      toast({ title: `A step keeps ${max} photos at most. Remove one first.` });
      return;
    }
    let ids = [...selected];
    setProgress({ done: 0, total: chosen.length });
    for (const [index, file] of chosen.entries()) {
      const problem = imageProblem(file);
      if (problem) {
        toast({ title: problem, description: file.name });
        continue;
      }
      const form = new FormData();
      form.set("file", file);
      form.set("source", "upload");
      if (projectId) form.set("projectId", projectId);
      if (projectId && stage) form.set("stage", stage);
      appendImageFacts(form, await readImage(file));
      const result = await settle(uploadImage(form));
      setProgress({ done: index + 1, total: chosen.length });
      if (!result.ok) {
        toast({ title: result.error, description: file.name });
        continue;
      }
      const saved = result.value;
      onUploaded({
        id: saved.id,
        src: saved.imageSrc,
        color: saved.palette[0]?.hex ?? "#E6E8E1",
        alt: null,
        label: file.name,
      });
      ids = mode === "one" ? [saved.id] : [...ids, saved.id];
      onChange(ids);
    }
    setProgress(null);
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => (progress ? undefined : onOpenChange(next))}
      title={title}
      description={
        mode === "one"
          ? "Upload the motif's photo, or pick one you saved."
          : "Upload photos from the visit, or pick ones you saved. They show in the order you pick them."
      }
      size="md"
    >
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="primary"
          size="md"
          icon={ImageUp}
          aria-disabled={Boolean(progress) || full || undefined}
          onClick={() => fileRef.current?.click()}
        >
          {progress ? `Uploading ${Math.min(progress.done + 1, progress.total)} of ${progress.total}` : "Upload photos"}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple={mode === "many"}
          hidden
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = "";
            if (files.length > 0) void upload(files);
          }}
        />
        {mode === "many" ? (
          <p id={countId} className="font-mono text-12 text-ink-2">
            {selected.length} of {max} picked
          </p>
        ) : null}
      </div>

      <section aria-label="Your pictures" className="flex flex-col gap-2.5">
        <h3 className="text-14 font-semibold">Your pictures</h3>
        {pictures.length === 0 ? (
          <p className="text-14 text-ink-2">No pictures saved yet. Upload photos from the visit.</p>
        ) : (
          <ul className="grid max-h-[46dvh] grid-cols-3 gap-2.5 overflow-y-auto p-0.5 sm:grid-cols-4">
            {pictures.map((picture) => {
              const on = selected.includes(picture.id);
              const place = selected.indexOf(picture.id) + 1;
              return (
                <li key={picture.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-describedby={mode === "many" ? countId : undefined}
                    onClick={() => toggle(picture.id)}
                    className={cx(
                      "relative block w-full cursor-pointer text-left",
                      on ? "outline-2 outline-offset-0 outline-ink" : "hover:opacity-90",
                    )}
                  >
                    <PictureTile src={picture.src} color={picture.color} alt={null} className="aspect-square w-full" />
                    <span className="block truncate pt-1 text-12 text-ink-2">{picture.label}</span>
                    {on ? (
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-ink font-mono text-11 text-on-ink"
                      >
                        {mode === "many" ? place : <Check size={12} strokeWidth={2} />}
                      </span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <Button variant="outline" size="md" className="self-start" onClick={() => onOpenChange(false)}>
        Done
      </Button>
    </Sheet>
  );
}

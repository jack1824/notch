"use client";

import { Camera, Check, ImagePlus, X } from "lucide-react";
import { useId, useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import type { SamplePhotoView } from "@/lib/data/samples";
import type { ToolItemOption } from "@/lib/data/toolkit-common";
import { SamplePhoto } from "./SamplePhoto";

// The sample's photos: upload new ones (from the phone's camera or files) or choose pictures
// already in the Swatchbook. The first photo is the one the card shows. Uploads are saved to
// the Swatchbook straight away (uploadImage), so a photo is never lost with an unsent form.

export interface PhotoFieldProps {
  ids: readonly string[];
  /** Every photo the form can show, by item id. */
  photos: Readonly<Record<string, SamplePhotoView>>;
  /** The student's pictures, for "Choose from your Swatchbook". */
  pictures: readonly ToolItemOption[];
  /** Photos uploading now. */
  uploading: number;
  max: number;
  onUpload: (files: File[]) => void;
  onToggle: (id: string) => void;
}

export function PhotoField({ ids, photos, pictures, uploading, max, onUpload, onToggle }: PhotoFieldProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [choosing, setChoosing] = useState(false);
  const hintId = useId();
  const panelId = useId();
  const full = ids.length + uploading >= max;
  const images = pictures.filter((picture) => picture.kind === "image");

  function onFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])].slice(0, Math.max(0, max - ids.length - uploading));
    event.target.value = "";
    if (files.length > 0) onUpload(files);
  }

  return (
    <fieldset className="flex flex-col gap-2.5" aria-describedby={hintId}>
      <legend className="pb-1 text-14 font-semibold text-ink">Photos</legend>
      <p id={hintId} className="text-13 text-ink-2">
        The first photo shows on the card. New photos go to your Swatchbook too.
      </p>
      {ids.length + uploading > 0 ? (
        <ul className="flex flex-wrap gap-3" aria-label="Photos of this sample">
          {ids.map((id, i) => {
            const photo = photos[id] ?? null;
            return (
              <li key={id} className="relative">
                <SamplePhoto photo={photo} alt={photo?.alt ?? `Photo ${i + 1}`} className="size-16 border border-line" />
                <button
                  type="button"
                  aria-label={`Remove photo ${i + 1}`}
                  onClick={() => onToggle(id)}
                  className="touch-target absolute -top-2 -right-2 grid size-6 cursor-pointer place-items-center rounded-full border border-line bg-card text-ink transition-colors hover:border-ink"
                >
                  <X size={14} strokeWidth={1.75} aria-hidden />
                </button>
              </li>
            );
          })}
          {Array.from({ length: uploading }, (_, i) => (
            <li
              key={`uploading-${i}`}
              className="grid size-16 place-items-center border border-line bg-paper-2 text-12 text-ink-2"
            >
              Saving
            </li>
          ))}
        </ul>
      ) : null}
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={onFiles}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          icon={Camera}
          aria-disabled={full || undefined}
          onClick={full ? undefined : () => fileRef.current?.click()}
        >
          Add a photo
        </Button>
        {images.length > 0 ? (
          <Button
            variant="quiet"
            size="sm"
            icon={ImagePlus}
            aria-expanded={choosing}
            aria-controls={panelId}
            onClick={() => setChoosing((open) => !open)}
          >
            {choosing ? "Done choosing" : "Choose from your Swatchbook"}
          </Button>
        ) : null}
      </div>
      {full ? <p className="text-13 text-ink-2">That is {max} photos, the most a sample keeps.</p> : null}
      {choosing ? (
        <ul
          id={panelId}
          aria-label="Your Swatchbook pictures"
          className="grid max-h-64 grid-cols-4 gap-2 overflow-y-auto border border-line bg-card p-2 sm:grid-cols-6"
        >
          {images.map((picture) => {
            const on = ids.includes(picture.id);
            return (
              <li key={picture.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={picture.alt ?? picture.label}
                  disabled={!on && full}
                  onClick={() => onToggle(picture.id)}
                  className={cx(
                    "relative block aspect-square w-full cursor-pointer overflow-hidden border border-line disabled:cursor-not-allowed disabled:opacity-60",
                    on && "ring-2 ring-ink",
                  )}
                >
                  {picture.src ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a stored file of any size, as a small crop
                    <img src={picture.src} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="block size-full forced-color-adjust-none"
                      style={{ backgroundColor: picture.color }}
                    />
                  )}
                  {on ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-ink text-on-ink"
                    >
                      <Check size={12} strokeWidth={2} />
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </fieldset>
  );
}

"use client";

import { Camera, ImageUp, Link2, NotebookPen, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { saveTextItem, uploadImage, type ActionResult, type SavedItem } from "@/app/studio/actions";
import { Button } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { StudioProjectRef } from "@/lib/data/studio";
import { useStudioAccent } from "./StudioAccent";
import { useCapture } from "./StudioUI";
import { imageProblem, MAX_TEXT, settle } from "@/lib/saving";
import { SOMEDAY_TAG } from "./swatchbook/model";

// The capture sheet (docs/SCREENS.md §3, the look of MobileCapture.dc.html): "Save to Notch"
// with the notch mark, four ways to add something (take a photo, upload an image, paste a
// link, write a note), where to save it (MobileCapture.dc.html:39-44: the Swatchbook only,
// an active project, or Someday; the active project by default), an optional note and Save.
// Saving takes one tap once there is something to save. A bottom sheet on phones and a
// centered panel from md up (Sheet). The capture button, the command menu's "Capture a
// reference" and the empty Today and Swatchbook open it (useCapture).
//
// Save stores the capture in the local store (src/app/studio/actions.ts): an image with
// uploadImage, a link or a note with saveTextItem, in the chosen project's references, or
// tagged "Someday" (Someday has no page yet). It lands at the top left of the cutting table.
// The button says "Saving" until the store answers; then the sheet closes and the toast's
// "Open Swatchbook" opens the Swatchbook on the saved item, which every page already has
// with its refreshed data. A failed save keeps the sheet open and says why. The palette tags
// ("Tagged for you", MobileCapture.dc.html:33-36) come with palette extraction in M5.

export interface CaptureSheetProps {
  /** The active projects, offered under "Save to". */
  projects: StudioProjectRef[];
}

export function CaptureSheet({ projects }: CaptureSheetProps) {
  const capture = useCapture();
  // Counts this session's captures, so each lands a step further in on the table. Kept here,
  // since the form below starts fresh every time the sheet opens.
  const saves = useRef(0);
  const nextPlace = useCallback((): TablePlace => {
    const offset = (saves.current++ % 8) * TABLE_START.step;
    return {
      x: TABLE_START.x + offset,
      y: TABLE_START.y + offset,
      // A slight tilt on first placement, between -2.5 and 2 degrees.
      rotation: Math.round((Math.random() * 4.5 - 2.5) * 10) / 10,
    };
  }, []);

  return (
    <Sheet
      open={capture.isOpen}
      onOpenChange={capture.setOpen}
      title="Save to Notch"
      titleLead={
        <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true" className="shrink-0 fill-accent">
          <path d="M1 2 L17 2 L9 16 Z" />
        </svg>
      }
    >
      {/* Mounted only while the sheet is open, so every capture starts fresh. */}
      <CaptureForm projects={projects} nextPlace={nextPlace} onSaved={() => capture.setOpen(false)} />
    </Sheet>
  );
}

type Method = "camera" | "upload" | "link" | "note";

interface ChosenImage {
  file: File;
  /** An object URL for the preview; revoked when it changes and when the sheet closes. */
  url: string;
}

const SWATCHBOOK = "swatchbook";
const SOMEDAY = "someday";

const METHODS: { value: Method; label: string; icon: LucideIcon }[] = [
  { value: "camera", label: "Take a photo", icon: Camera },
  { value: "upload", label: "Upload an image", icon: ImageUp },
  { value: "link", label: "Paste a link", icon: Link2 },
  { value: "note", label: "Write a note", icon: NotebookPen },
];

/** A pasted link as a full URL, or null when it does not look like one. */
function toLink(value: string): string | null {
  const text = value.trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    return /^https?:$/.test(url.protocol) && url.hostname.includes(".") ? url.href : null;
  } catch {
    return null;
  }
}

/** The site a link is from, for its caption: "pinterest.com". */
function siteOf(link: string): string {
  return new URL(link).hostname.replace(/^www\./, "");
}

/** Where a new capture first sits on the cutting table: the top left, each one a step further in. */
const TABLE_START = { x: 40, y: 40, step: 28 };

interface TablePlace {
  x: number;
  y: number;
  rotation: number;
}

/** "2.4 MB", "640 KB". */
function fileSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

interface CaptureFormProps {
  projects: StudioProjectRef[];
  /** Where the next capture lands on the cutting table. */
  nextPlace: () => TablePlace;
  onSaved: () => void;
}

function CaptureForm({ projects, nextPlace, onSaved }: CaptureFormProps) {
  const { toast } = useToast();
  const { activeProjectId } = useStudioAccent();
  const ids = useId();

  const [method, setMethod] = useState<Method | null>(null);
  const [image, setImage] = useState<ChosenImage | null>(null);
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [caption, setCaption] = useState("");
  const [destination, setDestination] = useState<string>(
    activeProjectId && projects.some((project) => project.id === activeProjectId) ? activeProjectId : SWATCHBOOK,
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const cameraInput = useRef<HTMLInputElement>(null);
  const uploadInput = useRef<HTMLInputElement>(null);
  const linkInput = useRef<HTMLInputElement>(null);
  const noteInput = useRef<HTMLTextAreaElement>(null);
  const preview = useRef<HTMLImageElement>(null);

  // Free the preview's object URL when a new image replaces it and when the sheet closes.
  useEffect(() => {
    if (!image) return;
    return () => URL.revokeObjectURL(image.url);
  }, [image]);

  // Move to the field a tile just revealed.
  useEffect(() => {
    if (method === "link") linkInput.current?.focus();
    if (method === "note") noteInput.current?.focus();
  }, [method]);

  // Closed while saving: a failure can no longer show in the form, so it goes to a toast.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const showImage = (method === "camera" || method === "upload") && image !== null;
  const ready =
    showImage || (method === "link" && link.trim() !== "") || (method === "note" && noteText.trim() !== "");

  function choose(next: Method) {
    if (next === "camera") cameraInput.current?.click();
    else if (next === "upload") uploadInput.current?.click();
    else setMethod(next);
  }

  function onFile(from: "camera" | "upload") {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      // Clear the input so choosing the same file again still counts as a change.
      event.target.value = "";
      if (!file) return;
      setImage({ file, url: URL.createObjectURL(file) });
      setMethod(from);
    };
  }

  /** Saves what the form holds: an image, a link or a note. */
  function store(place: TablePlace): Promise<ActionResult<SavedItem>> | null {
    const project = projects.find((candidate) => candidate.id === destination);
    const projectId = project?.id;
    const tags = destination === SOMEDAY ? [SOMEDAY_TAG] : undefined;
    const note = caption.trim() || undefined;

    if ((method === "camera" || method === "upload") && image) {
      const form = new FormData();
      form.set("file", image.file);
      form.set("source", method);
      if (note) form.set("note", note);
      if (projectId) form.set("projectId", projectId);
      for (const tag of tags ?? []) form.append("tags", tag);
      // The picture's own size, which the table card keeps the proportions of.
      const width = preview.current?.naturalWidth;
      const height = preview.current?.naturalHeight;
      if (width && height) {
        form.set("width", String(width));
        form.set("height", String(height));
      }
      form.set("x", String(place.x));
      form.set("y", String(place.y));
      form.set("rotation", String(place.rotation));
      return uploadImage(form);
    }
    const url = method === "link" ? toLink(link) : null;
    if (url) {
      return saveTextItem({ kind: "link", url, sourceLabel: siteOf(url), note, projectId, tags, ...place });
    }
    if (method === "note" && noteText.trim()) {
      return saveTextItem({ kind: "note", note: noteText.trim(), projectId, tags, ...place });
    }
    return null;
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!ready || saving) return;
    if (method === "link" && !toLink(link)) {
      setLinkError(true);
      linkInput.current?.focus();
      return;
    }
    const tooLarge = showImage ? imageProblem(image.file) : null;
    if (tooLarge) {
      setSaveError(tooLarge);
      return;
    }
    const request = store(nextPlace());
    if (!request) return;
    const project = projects.find((candidate) => candidate.id === destination);
    const where = project?.title ?? (destination === SOMEDAY ? "Someday" : "Swatchbook");

    setSaving(true);
    setSaveError(null);
    const result = await settle(request);
    setSaving(false);
    if (!result.ok) {
      if (mounted.current) setSaveError(result.error);
      else toast({ title: result.error });
      return;
    }
    toast({
      title: `Saved to ${where}`,
      action: { label: "Open Swatchbook", href: `/studio/swatchbook?item=${encodeURIComponent(result.value.id)}` },
    });
    // A sheet closed while this was saving may have been opened again for the next capture:
    // only the form that is still showing this save closes the sheet.
    if (mounted.current) onSaved();
  }

  const destinations = [
    { value: SWATCHBOOK, label: "Swatchbook only" },
    ...projects.map((project) => ({ value: project.id, label: project.title })),
    { value: SOMEDAY, label: "Someday" },
  ];

  const hintId = `${ids}-hint`;
  const linkErrorId = `${ids}-link-error`;

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <div role="group" aria-label="How to add it" className="grid grid-cols-2 gap-2">
        {METHODS.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            aria-pressed={method === value}
            onClick={() => choose(value)}
            className={cx(
              "flex h-16 cursor-pointer flex-col items-center justify-center gap-1 border bg-card px-2 text-14 text-ink transition-colors",
              method === value ? "border-indigo ring-1 ring-indigo ring-inset" : "border-line hover:border-chalk",
            )}
          >
            <Icon size={18} strokeWidth={1.75} aria-hidden />
            {label}
          </button>
        ))}
      </div>
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={onFile("camera")} />
      <input ref={uploadInput} type="file" accept="image/*" hidden onChange={onFile("upload")} />

      {showImage ? (
        <div className="flex gap-3.5">
          {/* A local preview of the chosen file (an object URL), which next/image cannot load. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={preview} src={image.url} alt="" className="h-[120px] w-24 shrink-0 bg-paper-2 object-cover" />
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-14 break-words text-ink">{image.file.name}</span>
            <span className="font-mono text-12 text-chalk">{fileSize(image.file.size)}</span>
            <button
              type="button"
              onClick={() => {
                setImage(null);
                setMethod(null);
              }}
              className="mt-1 cursor-pointer self-start text-13 text-ink-2 underline underline-offset-2 transition-colors hover:text-ink touch-target"
            >
              Remove image
            </button>
          </div>
        </div>
      ) : null}

      {method === "link" ? (
        <Field
          label="Link"
          hint={
            linkError ? (
              <span id={linkErrorId} className="font-semibold text-ink">
                That does not look like a link. Paste the full address.
              </span>
            ) : undefined
          }
        >
          <TextInput
            ref={linkInput}
            type="url"
            inputMode="url"
            size="lg"
            border="line"
            maxLength={MAX_TEXT.link}
            placeholder="https://"
            value={link}
            aria-invalid={linkError || undefined}
            aria-describedby={linkError ? linkErrorId : undefined}
            onChange={(event) => {
              setLink(event.target.value);
              setLinkError(false);
            }}
          />
        </Field>
      ) : null}

      {method === "note" ? (
        <Field label="Note">
          <TextArea
            ref={noteInput}
            rows={4}
            maxLength={MAX_TEXT.note}
            placeholder="A fabric, a place, an idea to come back to"
            value={noteText}
            onChange={(event) => setNoteText(event.target.value)}
          />
        </Field>
      ) : null}

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1.5 text-13 text-ink-2">Save to</legend>
        {destinations.map((option) => (
          <label
            key={option.value}
            className="flex min-h-12 cursor-pointer items-center gap-3 border border-line bg-card px-3 py-2 text-15 text-ink has-checked:border-indigo has-checked:ring-1 has-checked:ring-indigo has-checked:ring-inset"
          >
            <input
              type="radio"
              name={`${ids}-destination`}
              value={option.value}
              checked={destination === option.value}
              onChange={() => setDestination(option.value)}
              className="size-[18px] shrink-0 cursor-pointer accent-indigo"
            />
            <span className="min-w-0">{option.label}</span>
          </label>
        ))}
      </fieldset>

      {/* A written note is the thing being saved, so it needs no second note. */}
      {method !== "note" ? (
        <Field label="Note, optional">
          <TextInput
            size="lg"
            border="line"
            maxLength={MAX_TEXT.note}
            placeholder="What caught your eye?"
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
          />
        </Field>
      ) : null}

      <div className="flex flex-col gap-2">
        {/* Inserted when a save fails, so it is read out at once. */}
        {saveError ? (
          <p role="alert" className="text-center text-14 font-semibold text-ink">
            {saveError}
          </p>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          size="xl"
          className="w-full"
          aria-disabled={!ready || saving || undefined}
          aria-describedby={ready ? undefined : hintId}
        >
          {saving ? "Saving" : "Save"}
        </Button>
        {ready ? null : (
          <p id={hintId} className="text-center text-13 text-ink-2">
            Add a photo, an image, a link or a note first.
          </p>
        )}
      </div>
    </form>
  );
}

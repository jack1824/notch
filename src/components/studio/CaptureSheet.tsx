"use client";

import { Camera, ImageUp, Link2, NotebookPen, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { savedFromLine, sourceCaption } from "@/lib/captions";
import { cx } from "@/lib/cx";
import type { StudioProjectRef } from "@/lib/data/studio";
import type { ItemSource } from "@/lib/types";
import { useStudioAccent } from "./StudioAccent";
import { useCapture, useCaptures } from "./StudioUI";
import type { BookItem } from "./swatchbook/model";

// The capture sheet (docs/SCREENS.md §3, the look of MobileCapture.dc.html): "Save to Notch"
// with the notch mark, four ways to add something (take a photo, upload an image, paste a
// link, write a note), where to save it (MobileCapture.dc.html:39-44: the Swatchbook only,
// an active project, or Someday; the active project by default), an optional note and Save.
// Saving takes one tap once there is something to save. A bottom sheet on phones and a
// centered panel from md up (Sheet). The capture button, the command menu's "Capture a
// reference" and the empty Today and Swatchbook open it (useCapture).
//
// Saving keeps the capture in the Studio's session store (useCaptures) as a Swatchbook item,
// with the chosen project (or Someday) as its link, and the toast's "Open Swatchbook" opens
// the Swatchbook on it. Stored for real from M5, with the palette tags ("Tagged for you",
// MobileCapture.dc.html:33-36) that palette extraction brings.

export interface CaptureSheetProps {
  /** The active projects, offered under "Save to". */
  projects: StudioProjectRef[];
}

export function CaptureSheet({ projects }: CaptureSheetProps) {
  const capture = useCapture();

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
      <CaptureForm projects={projects} onSaved={() => capture.setOpen(false)} />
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

interface CaptureFields {
  kind: BookItem["kind"];
  source: ItemSource;
  sourceLabel: string | null;
  note: string | null;
  imageSrc: string | null;
  tableWidth: number;
  tableHeight: number;
}

/** A capture as a Swatchbook item (src/components/studio/swatchbook/model.ts). */
function captureItem(fields: CaptureFields, projectIds: string[], index: number): BookItem {
  const source = { source: fields.source, source_label: fields.sourceLabel };
  const offset = (index % 8) * TABLE_START.step;
  return {
    id: `capture-${Date.now()}-${index}`,
    kind: fields.kind,
    title: null,
    note: fields.note,
    caption: sourceCaption(source),
    savedFrom: savedFromLine(source),
    // No palette until extraction arrives (M5), so no tile color either.
    color: null,
    palette: [],
    tags: [],
    sketch: null,
    tableWidth: fields.tableWidth,
    tableHeight: fields.tableHeight,
    x: TABLE_START.x + offset,
    y: TABLE_START.y + offset,
    // A slight tilt on first placement, between -2.5 and 2 degrees.
    rotation: Math.round((Math.random() * 4.5 - 2.5) * 10) / 10,
    projectIds,
    created_at: new Date().toISOString(),
    imageSrc: fields.imageSrc,
  };
}

/** "2.4 MB", "640 KB". */
function fileSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function CaptureForm({ projects, onSaved }: { projects: StudioProjectRef[]; onSaved: () => void }) {
  const { toast } = useToast();
  const { activeProjectId } = useStudioAccent();
  const captures = useCaptures();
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

  /** What is being saved, as the Swatchbook item's fields, or null when it is not ready. */
  function fields(): CaptureFields | null {
    const text = caption.trim() || null;
    if ((method === "camera" || method === "upload") && image) {
      // Table cards are drawn 180px wide, keeping the picture's proportions within reason.
      const width = preview.current?.naturalWidth || 4;
      const height = preview.current?.naturalHeight || 5;
      return {
        kind: "image",
        source: method,
        sourceLabel: null,
        note: text,
        // The store's own URL: the preview's is freed when the sheet closes.
        imageSrc: URL.createObjectURL(image.file),
        tableWidth: 180,
        tableHeight: Math.round(Math.min(320, Math.max(120, (height / width) * 180))),
      };
    }
    const url = method === "link" ? toLink(link) : null;
    if (url) {
      return {
        kind: "link",
        source: "web",
        sourceLabel: siteOf(url),
        note: text,
        imageSrc: null,
        tableWidth: 180,
        tableHeight: 120,
      };
    }
    if (method === "note" && noteText.trim()) {
      // A note typed here, like one typed on the cutting table: "upload" is the closest source.
      return {
        kind: "note",
        source: "upload",
        sourceLabel: null,
        note: noteText.trim(),
        imageSrc: null,
        tableWidth: 190,
        tableHeight: 120,
      };
    }
    return null;
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!ready) return;
    if (method === "link" && !toLink(link)) {
      setLinkError(true);
      linkInput.current?.focus();
      return;
    }
    const saved = fields();
    if (!saved) return;
    const project = projects.find((candidate) => candidate.id === destination);
    const links = project ? [project.id] : destination === SOMEDAY ? [SOMEDAY] : [];
    const item = captureItem(saved, links, captures.items.length);
    captures.add(item);
    const place = project?.title ?? (destination === SOMEDAY ? "Someday" : "Swatchbook");
    toast({
      title: `Saved to ${place}`,
      action: { label: "Open Swatchbook", href: `/studio/swatchbook?item=${encodeURIComponent(item.id)}` },
    });
    onSaved();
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
            placeholder="What caught your eye?"
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
          />
        </Field>
      ) : null}

      <div className="flex flex-col gap-2">
        <Button
          type="submit"
          variant="primary"
          size="xl"
          className="w-full"
          aria-disabled={!ready || undefined}
          aria-describedby={ready ? undefined : hintId}
        >
          Save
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

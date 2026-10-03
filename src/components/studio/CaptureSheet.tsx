"use client";

import { Camera, ImagePlus, ImageUp, Link2, NotebookPen, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  attachImage,
  saveItemPalettes,
  saveLink,
  saveTextItem,
  uploadImage,
  type SavedItem,
} from "@/app/studio/actions";
import { Button } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { StudioProjectRef } from "@/lib/data/studio";
import { appendImageFacts, readImage, type ImageFacts } from "@/lib/image-prep";
import { imageProblem, LINK_PROBLEM_TEXT, linkInText, MAX_TEXT, settle } from "@/lib/saving";
import type { PaletteColor } from "@/lib/types";
import { PaletteTags, type PaletteTagsState } from "./PaletteTags";
import { SaveToChoice } from "./SaveToChoice";
import { useStudioAccent } from "./StudioAccent";
import { useCapture } from "./StudioUI";
import { SOMEDAY_TAG } from "./swatchbook/model";

// The capture sheet (docs/SCREENS.md §3, the look of MobileCapture.dc.html): "Save to Notch"
// with the notch mark, four ways to add something (take a photo, upload an image, paste a
// link, write a note), where to save it ("Save to", MobileCapture.dc.html:39-44: the
// Swatchbook only, an active project, or Someday; the active project by default), an
// optional note and Save. Saving takes one tap once there is something to save. A bottom
// sheet on phones and a centered panel from md up (Sheet). The capture button, the command
// menu's "Capture a reference" and the empty Today and Swatchbook open it (useCapture).
//
// A photo or an image shows beside "Tagged for you" (MobileCapture.dc.html:30-38): its colors
// are read in the browser as soon as it is chosen (readImage in src/lib/image-prep.ts) and
// their names shown as tags; Save sends them with the picture (uploadImage), waiting at most
// two seconds for a read still going. The sheet then closes and the toast names the palette.
//
// A link is saved with saveLink, which fetches the page's picture and credit on the server
// (up to 16 seconds). The form gives way to the link's row: "Getting the picture", then the
// picture with its colors (read here and saved with saveItemPalettes), or, when the picture
// could not be fetched, the reason and "Add the picture", which saves the student's own file
// on the link (attachImage). "Open in Swatchbook" and "Done" finish. A note is saved with
// saveTextItem. Everything lands at the top left of the cutting table, in the chosen
// project's references, or tagged "Someday" (Someday has no page yet). A picture Notch
// cannot save says why beside it, in place of its colors; an address Notch refuses says why
// under the link field; any other failed save keeps the sheet open and says why under Save,
// until what is being saved changes. A sheet closed while saving reports in a toast.

export interface CaptureSheetProps {
  /** The active projects, offered under "Save to". */
  projects: StudioProjectRef[];
}

export function CaptureSheet({ projects }: CaptureSheetProps) {
  const capture = useCapture();
  // Counts this session's captures, so each lands a step further in on the table. Kept here,
  // since the form below starts fresh every time the sheet opens. The first step is chosen at
  // random, so the first capture of each visit does not cover the last one exactly.
  const saves = useRef<number | null>(null);
  const nextPlace = useCallback((): TablePlace => {
    saves.current ??= Math.floor(Math.random() * 8);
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

/** How long Save waits for the colors of a picture still being read before saving without them. */
const SAVE_WAIT_MS = 2000;

/** saveLink's refusals that are about the address itself: said under the link field. */
const LINK_REFUSALS: ReadonlySet<string> = new Set(Object.values(LINK_PROBLEM_TEXT));

/**
 * A pasted link as a full URL, or null when it does not look like one. The address may come
 * with words around it ("Look at this https://pin.it/abc!"): the first one counts, trimmed as
 * saveLink trims it (linkInText). A bare "vogue.com" gains https://.
 */
function toLink(value: string): string | null {
  const text = value.trim();
  const candidate = linkInText(text) ?? (text && !/\s/.test(text) ? text : null);
  if (!candidate) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(candidate) ? candidate : `https://${candidate}`);
    return /^https?:$/.test(url.protocol) && url.hostname.includes(".") ? url.href : null;
  } catch {
    return null;
  }
}

/** Why a typed link is invalid: "blocked_address" for localhost/IP, "invalid_url" for anything else. */
function linkValidationError(value: string): string {
  const text = value.trim();
  const candidate = linkInText(text) ?? (text && !/\s/.test(text) ? text : null);
  if (candidate) {
    try {
      const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(candidate) ? candidate : `https://${candidate}`);
      if (/^https?:$/.test(url.protocol) && !url.hostname.includes(".")) {
        return LINK_PROBLEM_TEXT.blocked_address;
      }
    } catch {
      // fall through to invalid_url
    }
  }
  return LINK_PROBLEM_TEXT.invalid_url;
}

/** The site a link is from, for the link's row: "pinterest.com". */
function siteOf(link: string): string {
  return new URL(link).hostname.replace(/^www\./, "");
}

/** "Madder red, Indigo, Raw khadi": a palette's names for the toast after a save. */
function paletteNames(palette: readonly PaletteColor[]): string | undefined {
  const names = [...new Set(palette.map((color) => color.name))];
  return names.length > 0 ? names.join(", ") : undefined;
}

function tagsFor(palette: readonly PaletteColor[]): PaletteTagsState {
  return palette.length > 0 ? { status: "ready", colors: palette } : { status: "none" };
}

/** The work's answer, or `fallback` once `ms` have passed without one. */
function within<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    void work.then((value) => {
      clearTimeout(timer);
      resolve(value);
    });
  });
}

/** Where a new capture first sits on the cutting table: the top left, each one a step further in. */
const TABLE_START = { x: 40, y: 40, step: 28 };

interface TablePlace {
  x: number;
  y: number;
  rotation: number;
}

/** A pasted link once Save is pressed: saving, then saved with or without its picture. */
interface LinkSave {
  /** "pinterest.com", from the address pasted. */
  site: string;
  /** "Swatchbook", a project's title or "Someday". */
  where: string;
  /** The saved item; null while saveLink fetches the page. */
  item: SavedItem | null;
  /** Why it was saved without its picture (LINK_PROBLEM_TEXT). */
  notice: string | null;
  /** What the 96 x 120 block shows: the fetched picture, or the student's own file. */
  picture: string | null;
  palette: PaletteTagsState;
  /** "Add the picture" is saving the student's file. */
  adding: boolean;
  /** Why adding the picture failed. */
  error: string | null;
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
  const [imagePalette, setImagePalette] = useState<PaletteTagsState>({ status: "none" });
  const [link, setLink] = useState("");
  // Why the link cannot be saved (not a link, or an address Notch must not open).
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkSave, setLinkSave] = useState<LinkSave | null>(null);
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
  // The chosen picture's size and colors, being read since it was chosen. The count drops the
  // answer for a picture that has been replaced or removed since.
  const facts = useRef<Promise<ImageFacts | null> | null>(null);
  const reads = useRef(0);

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
  // A picture uploadImage would refuse (its type or size), said beside it as soon as it is chosen.
  const imageError = showImage ? imageProblem(image.file) : null;

  const project = projects.find((candidate) => candidate.id === destination);
  const where = project?.title ?? (destination === SOMEDAY ? "Someday" : "Swatchbook");

  function choose(next: Method) {
    if (next === "camera") cameraInput.current?.click();
    else if (next === "upload") uploadInput.current?.click();
    else {
      setMethod(next);
      // A failed save was about what was being saved before.
      setSaveError(null);
    }
  }

  function onFile(event: ChangeEvent<HTMLInputElement>, from: "camera" | "upload") {
    const file = event.target.files?.[0];
    // Clear the input so choosing the same file again still counts as a change.
    event.target.value = "";
    if (!file) return;
    setImage({ file, url: URL.createObjectURL(file) });
    setMethod(from);
    setSaveError(null);
    const read = ++reads.current;
    // A picture that cannot be saved is not read: its refusal shows where the colors would.
    if (imageProblem(file)) {
      facts.current = null;
      setImagePalette({ status: "none" });
      return;
    }
    const reading = readImage(file);
    facts.current = reading;
    setImagePalette({ status: "reading" });
    void reading.then((found) => {
      if (read === reads.current && mounted.current) setImagePalette(tagsFor(found?.palette ?? []));
    });
  }

  function removeImage() {
    reads.current++;
    facts.current = null;
    setImage(null);
    setMethod(null);
    setImagePalette({ status: "none" });
    setSaveError(null);
  }

  /** The chosen picture's size and colors, waiting a little for a read still going. */
  async function chosenFacts(): Promise<ImageFacts | null> {
    const found = facts.current ? await within(facts.current, SAVE_WAIT_MS, null) : null;
    if (found) return found;
    // The read did not finish in time (or failed): the preview's size, without colors.
    const width = preview.current?.naturalWidth;
    const height = preview.current?.naturalHeight;
    return width && height ? { width, height, palette: [] } : null;
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    // A refused picture's reason is already beside it, and Save is described by it.
    if (!ready || saving || imageError) return;
    if (method === "link" && !toLink(link)) {
      setLinkError(linkValidationError(link));
      linkInput.current?.focus();
      return;
    }
    const projectId = project?.id;
    const tags = destination === SOMEDAY ? [SOMEDAY_TAG] : undefined;
    const note = caption.trim() || undefined;
    const place = nextPlace();
    setSaving(true);
    setSaveError(null);

    if (showImage) {
      const form = new FormData();
      form.set("file", image.file);
      form.set("source", method);
      if (note) form.set("note", note);
      if (projectId) form.set("projectId", projectId);
      for (const tag of tags ?? []) form.append("tags", tag);
      // The picture's own size (the table card keeps its proportions) and its colors.
      appendImageFacts(form, await chosenFacts());
      form.set("x", String(place.x));
      form.set("y", String(place.y));
      form.set("rotation", String(place.rotation));
      const result = await settle(uploadImage(form));
      setSaving(false);
      if (!result.ok) return failed(result.error);
      return saved(result.value, paletteNames(result.value.palette));
    }

    if (method === "link") {
      return saveTheLink(toLink(link) as string, { note, projectId, tags, ...place });
    }

    const result = await settle(saveTextItem({ kind: "note", note: noteText.trim(), projectId, tags, ...place }));
    setSaving(false);
    if (!result.ok) return failed(result.error);
    saved(result.value);
  }

  function failed(error: string) {
    if (mounted.current) setSaveError(error);
    else toast({ title: error });
  }

  /** The sheet closes on a saved picture or note, and the toast offers the Swatchbook. */
  function saved(item: SavedItem, description?: string) {
    toast({ title: `Saved to ${where}`, description, action: openAction(item.id) });
    // A sheet closed while this was saving may have been opened again for the next capture:
    // only the form that is still showing this save closes the sheet.
    if (mounted.current) onSaved();
  }

  async function saveTheLink(url: string, input: Omit<Parameters<typeof saveLink>[0], "url">) {
    const site = siteOf(url);
    const base = { site, where, notice: null, picture: null, palette: { status: "none" } as const, adding: false, error: null };
    setLinkSave({ ...base, item: null });
    const result = await settle(saveLink({ url, ...input }));
    setSaving(false);
    if (!result.ok) {
      if (!mounted.current) return failed(result.error);
      // Nothing was saved: back to the form, with the link still in its field. A refused
      // address is said under the field; any other failure under Save.
      setLinkSave(null);
      if (LINK_REFUSALS.has(result.error)) setLinkError(result.error);
      else setSaveError(result.error);
      requestAnimationFrame(() => linkInput.current?.focus());
      return;
    }
    const { item, notice } = result.value;
    // Its colors are read and saved even when the sheet has been closed meanwhile.
    const colors = item.imageSrc ? readSavedColors(item) : null;
    if (!mounted.current) {
      toast({
        title: item.imageSrc ? `Saved to ${where}` : `Saved the link to ${where}`,
        description: notice ?? undefined,
        action: openAction(item.id),
      });
      return;
    }
    setLinkSave({
      ...base,
      item,
      notice,
      picture: item.imageSrc,
      palette: item.imageSrc ? { status: "reading" } : { status: "none" },
    });
    const palette = await colors;
    if (palette && mounted.current) {
      setLinkSave((current) => (current?.item?.id === item.id ? { ...current, palette: tagsFor(palette) } : current));
    }
  }

  /** Reads a fetched picture's colors and saves them on the item (the server names them). */
  async function readSavedColors(item: SavedItem): Promise<PaletteColor[]> {
    const found = item.imageSrc ? await readImage(item.imageSrc) : null;
    if (found && found.palette.length > 0) {
      void settle(
        saveItemPalettes([
          { itemId: item.id, hexes: found.palette.map((color) => color.hex), width: found.width, height: found.height },
        ]),
      );
    }
    return found?.palette ?? [];
  }

  const hintId = `${ids}-hint`;
  const linkErrorId = `${ids}-link-error`;
  const imageErrorId = `${ids}-image-error`;

  if (linkSave) return <LinkResult state={linkSave} onChange={setLinkSave} onDone={onSaved} />;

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
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(event) => onFile(event, "camera")} />
      <input ref={uploadInput} type="file" accept="image/*" hidden onChange={(event) => onFile(event, "upload")} />

      {showImage ? (
        // MobileCapture.dc.html:30-38: the 96 x 120 picture beside "Tagged for you".
        <div className="flex gap-3.5">
          {/* A local preview of the chosen file (an object URL), which next/image cannot load. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={preview} src={image.url} alt="" className="h-[120px] w-24 shrink-0 bg-paper-2 object-cover" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            {imageError ? (
              // Inserted when a refused picture is chosen, so it is read out at once.
              <p id={imageErrorId} role="alert" className="text-14 font-semibold text-ink">
                {imageError}
              </p>
            ) : (
              <PaletteTags state={imagePalette} />
            )}
            <button
              type="button"
              onClick={removeImage}
              className="mt-auto cursor-pointer self-start text-13 text-ink-2 underline underline-offset-2 transition-colors hover:text-ink touch-target"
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
                {linkError}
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
            aria-invalid={linkError !== null || undefined}
            aria-describedby={linkError ? linkErrorId : undefined}
            onChange={(event) => {
              setLink(event.target.value);
              setLinkError(null);
              setSaveError(null);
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
            onChange={(event) => {
              setNoteText(event.target.value);
              setSaveError(null);
            }}
          />
        </Field>
      ) : null}

      <SaveToChoice
        options={[
          { value: SWATCHBOOK, label: "Swatchbook only" },
          ...projects.map((option) => ({ value: option.id, label: option.title })),
          { value: SOMEDAY, label: "Someday" },
        ]}
        value={destination}
        onChange={setDestination}
      />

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
          aria-disabled={!ready || saving || imageError !== null || undefined}
          aria-describedby={!ready ? hintId : imageError ? imageErrorId : undefined}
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

/** The Swatchbook toast action that opens the saved item. */
function openAction(id: string) {
  return { label: "Open Swatchbook", href: `/studio/swatchbook?item=${encodeURIComponent(id)}` };
}

interface LinkResultProps {
  state: LinkSave;
  onChange: (update: (current: LinkSave | null) => LinkSave | null) => void;
  /** "Open in Swatchbook" and "Done": the sheet closes. */
  onDone: () => void;
}

/**
 * A pasted link once Save is pressed, in the capture sheet's 96 x 120 row: "Getting the
 * picture" while saveLink fetches the page; then the picture and its colors, or the reason
 * the picture could not be fetched and "Add the picture". The picture block and the row
 * stay where they are from the first state to the last.
 */
function LinkResult({ state, onChange, onDone }: LinkResultProps) {
  const { toast } = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const doneButton = useRef<HTMLButtonElement>(null);
  const objectUrls = useRef<string[]>([]);
  const { site, where, item, notice, picture, palette, adding, error } = state;
  const getting = item === null;

  // The Save button that started this has gone: carry on from the button in its place.
  useEffect(() => {
    doneButton.current?.focus();
  }, []);

  // Closed while the picture saves: the answer goes to a toast.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const urls = objectUrls.current;
    return () => {
      mounted.current = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  async function addPicture(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !item || adding) return;
    const problem = imageProblem(file);
    if (problem) {
      onChange((current) => current && { ...current, error: problem });
      return;
    }
    const url = URL.createObjectURL(file);
    objectUrls.current.push(url);
    onChange((current) => current && { ...current, picture: url, palette: { status: "reading" }, adding: true, error: null });
    const found = await readImage(file);
    if (mounted.current) onChange((current) => current && { ...current, palette: tagsFor(found?.palette ?? []) });
    const form = new FormData();
    form.set("file", file);
    appendImageFacts(form, found);
    const result = await settle(attachImage(item.id, form));
    if (!mounted.current) {
      toast(result.ok ? { title: `Added the picture in ${where}`, action: openAction(item.id) } : { title: result.error });
      return;
    }
    if (!result.ok) {
      onChange((current) => current && { ...current, picture: null, palette: { status: "none" }, adding: false, error: result.error });
      return;
    }
    onChange((current) => current && { ...current, item: result.value, notice: null, adding: false });
    doneButton.current?.focus();
  }

  const savedPicture = item?.kind === "image";

  return (
    <div className="flex animate-fade-in flex-col gap-4">
      <div className="flex gap-3.5">
        <div className="grid h-[120px] w-24 shrink-0 place-items-center overflow-hidden bg-paper-2">
          {picture ? (
            // The fetched picture (same origin, /api/files) or the student's file (an object URL).
            // eslint-disable-next-line @next/next/no-img-element
            <img src={picture} alt="" className="size-full animate-fade-in object-cover" />
          ) : getting ? null : (
            <Link2 size={18} strokeWidth={1.75} aria-hidden className="text-ink-2" />
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="text-14 wrap-break-word text-ink">{site}</span>
          {getting ? (
            <span role="status" className="text-13 text-ink-2">
              Getting the picture
            </span>
          ) : picture ? (
            <PaletteTags state={palette} />
          ) : (
            <p className="text-13 text-ink-2">{notice ?? "Notch saved the link without its picture."}</p>
          )}
        </div>
      </div>

      {/* Present from the start, so "Saved to ..." is read out when it arrives. */}
      <p role="status" className={cx("text-15 text-ink", getting && "sr-only")}>
        {getting ? "" : savedPicture ? `Saved to ${where}` : `Saved the link to ${where}`}
      </p>

      <input type="file" accept="image/*" hidden ref={fileInput} onChange={addPicture} />

      <div className="flex flex-col gap-2">
        {error ? (
          <p role="alert" className="text-center text-14 font-semibold text-ink">
            {error}
          </p>
        ) : null}
        {getting ? null : savedPicture && !adding ? (
          <Button asChild variant="outline" size="xl" className="w-full">
            <Link href={`/studio/swatchbook?item=${encodeURIComponent(item.id)}`} onClick={onDone}>
              Open in Swatchbook
            </Link>
          </Button>
        ) : (
          <Button
            variant="outline"
            size="xl"
            icon={ImagePlus}
            className="w-full"
            aria-disabled={adding || undefined}
            onClick={() => fileInput.current?.click()}
          >
            {adding ? "Saving the picture" : "Add the picture"}
          </Button>
        )}
        <Button
          ref={doneButton}
          variant="primary"
          size="xl"
          className="w-full"
          aria-disabled={getting || undefined}
          onClick={onDone}
        >
          {getting ? "Saving" : "Done"}
        </Button>
      </div>
    </div>
  );
}

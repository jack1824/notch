"use client";

import { ImagePlus, Link2, NotebookPen } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import {
  addItemToProject,
  attachImage,
  editItemDetails,
  saveItemPalettes,
  tagItem,
  type ActionResult,
} from "@/app/studio/actions";
import { PaletteTags, type PaletteTagsState } from "@/components/studio/PaletteTags";
import { SaveToChoice } from "@/components/studio/SaveToChoice";
import { SOMEDAY_TAG } from "@/components/studio/swatchbook/model";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { cx } from "@/lib/cx";
import type { SharedItemView, StudioProjectRef } from "@/lib/data/studio";
import { appendImageFacts, readImage, readPalettes } from "@/lib/image-prep";
import { imageProblem, LINK_PROBLEM_TEXT, MAX_TEXT, settle, type LinkProblem } from "@/lib/saving";
import { MAX_SHARE_FILES } from "@/lib/share";
import type { PaletteColor } from "@/lib/types";

// The share page once the share is saved (docs/SCREENS.md §11, MobileCapture.dc.html:24-49):
// the receiving route (src/app/share-target/receive/route.ts) has put it in the Swatchbook
// already, so leaving never loses it. The page shows what was saved and lets the student
// file it in the same tap as leaving: "Save to" (the Swatchbook only by default, a project,
// or Someday), a note, and Done, which adds it to the project or tags it, saves the note,
// then closes the window (back to the app that shared) or opens it in the Swatchbook.
//
// "Tagged for you" holds the palette's names. A shared picture is saved without them (the
// server reads no pixels), so the page reads its colors here from the stored copy, the same
// pass the Swatchbook runs (readPalettes), and saves them in one saveItemPalettes call. A
// link whose picture could not be fetched (an Instagram post, a site that refused) says why
// and offers "Add the picture", a screenshot from the phone (attachImage).
//
// Actions run outside transitions (a pending one holds back navigation), through settle(),
// with the page's own state for what is pending.

const SWATCHBOOK = "swatchbook";
const SOMEDAY = "someday";

/** How long Done waits for the colors to be read and saved before it leaves anyway; the Swatchbook fills in the rest. */
const PALETTE_SAVE_WAIT_MS = 2500;
/** When window.close() was refused, after this the page opens the Swatchbook instead. */
const CLOSE_FALLBACK_MS = 300;

export interface ShareSavedProps {
  /** What the share saved, the student's own items (shareView). */
  items: SharedItemView[];
  /** The active projects, offered under "Save to". */
  projects: StudioProjectRef[];
  /** Pictures in the share that were not saved (a HEIC photo, one over 15 MB, one past the limit). */
  refused: number;
  /** How many of those went past the most one share saves (MAX_SHARE_FILES). */
  capped: number;
  /** Why a shared link was saved without its picture, when the route knew. */
  notice: LinkProblem | null;
  className?: string;
}

/** A link's picture the student added here. */
interface Attached {
  /** The chosen file, shown until the page leaves (an object URL). */
  previewSrc: string;
  palette: PaletteColor[];
}

/** The note the share brought, when every item has the same one. */
function sharedNote(items: SharedItemView[]): string {
  const notes = new Set(items.map((item) => item.note ?? ""));
  return notes.size === 1 ? [...notes][0] : "";
}

/**
 * Several pictures' colors as one list, each picture's main color first, then each one's
 * second, so the five tags shown speak for every picture, not only the first.
 */
function interleave(palettes: PaletteColor[][]): PaletteColor[] {
  const longest = Math.max(0, ...palettes.map((palette) => palette.length));
  return Array.from({ length: longest }, (_, rank) => palettes.flatMap((palette) => palette[rank] ?? [])).flat();
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/** "15 MB" kept on one line. */
const SIZE_LIMIT = "15\u00a0MB";

/** Why pictures were left out: past the limit of one share, the wrong type or size, or both. */
function refusedLine(refused: number, capped: number): string {
  const count = refused === 1 ? "1 picture was not saved." : `${refused} pictures were not saved.`;
  if (capped >= refused) return `${count} Notch saves up to ${MAX_SHARE_FILES} pictures from one share.`;
  if (capped > 0) {
    return `${count} Notch saves up to ${MAX_SHARE_FILES} pictures from one share, as JPEG, PNG, WebP, GIF or AVIF images up to ${SIZE_LIMIT}.`;
  }
  return `${count} Notch keeps JPEG, PNG, WebP, GIF and AVIF images up to ${SIZE_LIMIT}.`;
}

export function ShareSaved({ items, projects, refused, capped, notice, className }: ShareSavedProps) {
  const ids = useId();
  const noteItems = items.every((item) => item.kind === "note");

  // The pictures to read colors from, fixed when the page opens: a refresh after a save
  // must not start the pass again.
  const [toRead] = useState(() =>
    items.flatMap((item) => (item.needsPalette && item.imageSrc ? [{ itemId: item.id, src: item.imageSrc }] : [])),
  );
  const [reading, setReading] = useState(toRead.length > 0);
  const [read, setRead] = useState<Record<string, PaletteColor[]>>({});
  const paletteSave = useRef<Promise<unknown> | null>(null);

  const [attached, setAttached] = useState<Record<string, Attached>>({});
  const [attaching, setAttaching] = useState<{ itemId: string; previewSrc: string } | null>(null);
  const [attachError, setAttachError] = useState<string | null>(null);
  /** What the polite status line says about adding a picture. */
  const [attachStatus, setAttachStatus] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  /** The saved item's row: focus lands here once "Add the picture" is replaced by its tags. */
  const savedRow = useRef<HTMLDivElement>(null);

  const [initialNote] = useState(() => sharedNote(items));
  const [note, setNote] = useState(initialNote);
  const [destination, setDestination] = useState(SWATCHBOOK);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Read the colors of pictures saved without them, then save them all in one call. The
  // whole pass is kept in paletteSave from the start, so Done waits for the reading too.
  useEffect(() => {
    if (toRead.length === 0) return;
    const controller = new AbortController();
    paletteSave.current = (async () => {
      const entries = await readPalettes(toRead, controller.signal);
      if (controller.signal.aborted) return;
      if (entries.length === 0) {
        setReading(false);
        return;
      }
      const saving = settle(saveItemPalettes(entries));
      // Named here the way the server names them (paletteFromHexes), so the tags show at once.
      const { paletteFromHexes } = await import("@/lib/palette");
      if (controller.signal.aborted) return;
      setRead(Object.fromEntries(entries.map((entry) => [entry.itemId, paletteFromHexes(entry.hexes)])));
      setReading(false);
      await saving;
    })();
    return () => controller.abort();
  }, [toRead]);

  // Free the object URLs of pictures added here when the page goes.
  const previews = useRef<string[]>([]);
  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  /** The colors to show for an item: saved with it, added here, or read here. */
  function colorsOf(item: SharedItemView): PaletteColor[] {
    return attached[item.id]?.palette ?? (item.palette.length > 0 ? item.palette : (read[item.id] ?? []));
  }

  const colors = interleave(items.map(colorsOf));
  const tagsState: PaletteTagsState =
    colors.length > 0
      ? { status: "ready", colors }
      : reading || attaching
        ? { status: "reading" }
        : { status: "none" };

  async function addPicture(item: SharedItemView, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Cleared, so choosing the same file again after a failure still counts as a change.
    event.target.value = "";
    if (!file || attaching) return;
    const problem = imageProblem(file);
    if (problem) {
      setAttachError(problem);
      return;
    }
    const previewSrc = URL.createObjectURL(file);
    previews.current.push(previewSrc);
    setAttachError(null);
    setAttaching({ itemId: item.id, previewSrc });
    setAttachStatus("Adding the picture");
    const form = new FormData();
    form.set("file", file);
    appendImageFacts(form, await readImage(file));
    const result = await settle(attachImage(item.id, form));
    setAttaching(null);
    if (!result.ok) {
      // The button stays, so focus stays on it; the alert under it says why.
      setAttachStatus("");
      setAttachError(result.error);
      return;
    }
    // "Add the picture" gives way to the tags. Focus on it (or nowhere) would fall to the page,
    // so it moves to the row that now shows the picture and its colors. The row stays mounted
    // through the swap, so it can take focus before the button goes.
    const row = savedRow.current;
    const active = document.activeElement;
    if (row && (active === document.body || row.contains(active))) row.focus();
    setAttachStatus("Picture added.");
    setAttached((current) => ({ ...current, [item.id]: { previewSrc, palette: result.value.palette } }));
  }

  /** Files the share where the student chose, saves the note, then leaves. */
  async function finish() {
    if (busy || attaching) return;
    setBusy(true);
    setError(null);
    const project = projects.find((candidate) => candidate.id === destination);
    const noteChanged = !noteItems && note.trim() !== initialNote.trim();
    for (const item of items) {
      const steps: (() => Promise<ActionResult<unknown>>)[] = [];
      // Each is safe to repeat, so Done can be tapped again after a failure.
      if (project) steps.push(() => addItemToProject(item.id, project.id));
      if (destination === SOMEDAY) steps.push(() => tagItem(item.id, SOMEDAY_TAG));
      if (noteChanged) steps.push(() => editItemDetails(item.id, { note: note.trim() || null }));
      for (const step of steps) {
        const result = await settle(step());
        if (!result.ok) {
          setError(result.error);
          setBusy(false);
          return;
        }
      }
    }
    if (paletteSave.current) await Promise.race([paletteSave.current, wait(PALETTE_SAVE_WAIT_MS)]);
    leave();
  }

  /**
   * Back to the app that shared: an installed app opened by a share has only this page in
   * its history, so a script may close it. Anywhere else (a tab, a closed window refused)
   * the Swatchbook opens on what was saved, replacing this page.
   */
  function leave() {
    const swatchbook = `/studio/swatchbook?item=${encodeURIComponent(items[0].id)}`;
    if (window.history.length > 1) {
      window.location.replace(swatchbook);
      return;
    }
    window.close();
    window.setTimeout(() => window.location.replace(swatchbook), CLOSE_FALLBACK_MS);
  }

  const options = [
    { value: SWATCHBOOK, label: "Swatchbook only" },
    ...projects.map((project) => ({ value: project.id, label: project.title })),
    { value: SOMEDAY, label: "Someday" },
  ];
  const single = items.length === 1 ? items[0] : null;
  const attachErrorId = `${ids}-attach-error`;

  return (
    <div className={cx("flex flex-col gap-4", className)}>
      {single ? (
        // Focusable from script only: where focus goes when "Add the picture" gives way to the tags.
        <div ref={savedRow} tabIndex={-1} className="flex gap-3.5">
          <Tile item={single} src={attaching?.itemId === single.id ? attaching.previewSrc : attached[single.id]?.previewSrc} />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            {single.kind === "note" ? (
              <p className="line-clamp-6 text-15 wrap-break-word whitespace-pre-line text-ink">{single.note}</p>
            ) : single.kind === "link" && !attached[single.id] ? (
              <>
                <span className="text-14 wrap-break-word text-ink">{single.site ?? single.title ?? "Link"}</span>
                {attaching ? null : <p className="text-13 text-ink-2">{linkNotice(single, notice)}</p>}
                {/* Stays mounted while the picture is added, so focus stays on it. */}
                <Button
                  variant="quiet"
                  size="sm"
                  icon={ImagePlus}
                  className="self-start"
                  aria-disabled={attaching !== null || undefined}
                  aria-describedby={attachError ? attachErrorId : undefined}
                  onClick={() => fileInput.current?.click()}
                >
                  {attaching ? "Adding the picture" : "Add the picture"}
                </Button>
                {attachError ? (
                  <p id={attachErrorId} role="alert" className="text-13 font-semibold text-ink">
                    {attachError}
                  </p>
                ) : null}
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(event) => void addPicture(single, event)}
                />
              </>
            ) : (
              <PaletteTags state={tagsState} />
            )}
            {/* Mounted for the page's life, so "Adding the picture" and "Picture added." are read out. */}
            <span role="status" className="sr-only">
              {attachStatus}
            </span>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {/* Scrolls sideways when the pictures run past the sheet; focusable so keys can scroll it. */}
          <ul
            aria-label={`${items.length} pictures`}
            tabIndex={0}
            className="-mx-5 flex gap-2 overflow-x-auto px-5 md:-mx-6 md:px-6"
          >
            {items.map((item) => (
              <li key={item.id} className="shrink-0">
                <Tile item={item} />
              </li>
            ))}
          </ul>
          <PaletteTags state={tagsState} />
        </div>
      )}

      {refused > 0 ? <p className="text-14 text-ink">{refusedLine(refused, capped)}</p> : null}

      <SaveToChoice options={options} value={destination} onChange={setDestination} disabled={busy} />

      {/* A shared text is saved as the note itself, so it needs no second one. */}
      {noteItems ? null : (
        <Field label="Note, optional">
          <TextInput
            size="lg"
            border="line"
            maxLength={MAX_TEXT.note}
            placeholder="What caught your eye?"
            value={note}
            disabled={busy}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
      )}

      <div className="flex flex-col gap-2">
        {/* Inserted when filing fails, so it is read out at once. */}
        {error ? (
          <p role="alert" className="text-center text-14 font-semibold text-ink">
            {error}
          </p>
        ) : null}
        <Button
          type="button"
          variant="primary"
          size="xl"
          className="w-full"
          aria-disabled={busy || attaching !== null || undefined}
          onClick={() => void finish()}
        >
          {busy ? "Saving" : "Done"}
        </Button>
      </div>
    </div>
  );
}

/** Why a link was saved without its picture, in the words the Studio uses for it. */
function linkNotice(item: SharedItemView, notice: LinkProblem | null): string {
  if (notice) return LINK_PROBLEM_TEXT[notice];
  if (item.source === "instagram") return LINK_PROBLEM_TEXT.instagram_hidden;
  return "Notch could not get the picture from this link. Add one yourself to keep it.";
}

interface TileProps {
  item: SharedItemView;
  /** A picture chosen here, shown in place of the stored one. */
  src?: string;
}

/**
 * The 96 x 120 preview (MobileCapture.dc.html:31): the picture, or a tile marking a link or a
 * note. A picture sits on paper-2, never its own first color: a background-removed cut-out
 * would vanish into it.
 */
function Tile({ item, src }: TileProps) {
  const picture = src ?? item.imageSrc;
  if (picture) {
    return (
      // The stored copy (/api/files) or a file chosen here, which next/image cannot load.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={picture} alt="" className="h-[120px] w-24 shrink-0 bg-paper-2 object-cover" />
    );
  }
  const Icon = item.kind === "note" ? NotebookPen : Link2;
  return (
    <span
      aria-hidden="true"
      className={
        item.kind === "note"
          ? "grid h-[120px] w-24 shrink-0 place-items-center border border-line bg-note text-ink-2"
          : "grid h-[120px] w-24 shrink-0 place-items-center bg-paper-2 text-ink-2"
      }
    >
      <Icon size={18} strokeWidth={1.75} />
    </span>
  );
}

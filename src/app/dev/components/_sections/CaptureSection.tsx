"use client";

import { useRef, useState, type ReactNode } from "react";
import { PaletteTags, type PaletteTagsState } from "@/components/studio/PaletteTags";
import { SaveToChoice } from "@/components/studio/SaveToChoice";
import { ItemDetails, SourceLine, type ItemDetailsValue } from "@/components/studio/swatchbook/ItemDetails";
import { detailTitle, itemLabel, type BookItem } from "@/components/studio/swatchbook/model";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { savedFromLine, sourceCaption } from "@/lib/captions";
import { COLORS, studioProjects } from "@/lib/mock";
import { SAVE_FAILED } from "@/lib/saving";
import type { Item } from "@/lib/types";
import { CUTOUT_DRESS, TEST_STRIPES } from "./demo-pictures";

// What a capture or a share files, on /dev/components (M5): "Tagged for you" (PaletteTags,
// MobileCapture.dc.html:30-38), "Save to" (SaveToChoice, :39-44) and the Swatchbook's "Edit
// details" (ItemDetails, Swatchbook.dc.html:78-81), in the detail column and in the sheet
// below xl, where Sheet's onEscapeKeyDown keeps the sheet open while the details are edited.
// Saves here wait a moment and keep the words in this page only; nothing reaches the store.

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h3 className="text-15 font-semibold">{title}</h3>
        {note ? <p className="max-w-[640px] text-13 text-chalk">{note}</p> : null}
      </div>
      {children}
    </div>
  );
}

function Example({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-13 text-chalk">{label}</p>
      {children}
    </div>
  );
}

const EXAMPLES = "grid gap-x-12 gap-y-10 sm:grid-cols-2 xl:grid-cols-3";

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

// --- PaletteTags ---------------------------------------------------------------------------

const MONSOON_PRINT = [COLORS.madderRed, COLORS.rawKhadi, COLORS.indigo, COLORS.charcoal];
// Seven colors, two of them named alike: the tags show each name once, five at most.
const BUSY_PICTURE = [
  COLORS.denim,
  COLORS.unbleached,
  COLORS.rustThread,
  COLORS.fadedDenim,
  { name: "Denim", hex: "#3A4C66" },
  COLORS.charcoal,
  COLORS.sand,
];

/** The capture sheet's row: the 96 x 120 picture beside the tags (MobileCapture.dc.html:30). */
function TaggedRow({ src, state }: { src: string; state: PaletteTagsState }) {
  return (
    <div className="flex gap-3.5">
      {/* A generated test picture (a data URL), which next/image cannot load. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="h-[120px] w-24 shrink-0 bg-paper-2 object-cover" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <PaletteTags state={state} />
      </div>
    </div>
  );
}

function PaletteTagsDemo() {
  return (
    <Group
      title="Palette tags"
      note="The picture's color names as tags, beside the picture. While it is read, a plain line keeps the row's height; with nothing to read the block is left out. One polite status line reads the names out."
    >
      <div className={EXAMPLES}>
        <Example label="Reading the colors">
          <TaggedRow src={CUTOUT_DRESS} state={{ status: "reading" }} />
        </Example>
        <Example label="Ready, most used first (a cut-out on paper-2)">
          <TaggedRow src={CUTOUT_DRESS} state={{ status: "ready", colors: MONSOON_PRINT }} />
        </Example>
        <Example label="Seven colors: each name once, five at most">
          <TaggedRow src={TEST_STRIPES} state={{ status: "ready", colors: BUSY_PICTURE }} />
        </Example>
        <Example label="Nothing read: no block, the save still works">
          <TaggedRow src={TEST_STRIPES} state={{ status: "none" }} />
        </Example>
        <Example label="Its own label">
          <PaletteTags label="Colors in this picture" state={{ status: "ready", colors: MONSOON_PRINT.slice(0, 3) }} />
        </Example>
      </div>
    </Group>
  );
}

// --- SaveToChoice --------------------------------------------------------------------------

const SAVE_TO = [
  { value: "swatchbook", label: "Swatchbook only" },
  ...studioProjects.map((project) => ({ value: project.id, label: project.title })),
  { value: "someday", label: "Someday" },
];
const FIRST_PROJECT = SAVE_TO[1].value;

function SaveToDemo() {
  const [plain, setPlain] = useState("swatchbook");
  const [project, setProject] = useState(FIRST_PROJECT);
  return (
    <Group
      title="Save to"
      note="Real radio inputs in 48px rows: the arrow keys move the choice and the whole row is the target. The chosen row is ringed in indigo."
    >
      <div className={EXAMPLES}>
        <Example label="Swatchbook only, the default">
          <SaveToChoice options={SAVE_TO} value={plain} onChange={setPlain} className="max-w-[350px]" />
        </Example>
        <Example label="A project chosen">
          <SaveToChoice options={SAVE_TO} value={project} onChange={setProject} className="max-w-[350px]" />
        </Example>
        <Example label="Disabled while saving">
          <SaveToChoice options={SAVE_TO} value={FIRST_PROJECT} onChange={() => undefined} disabled className="max-w-[350px]" />
        </Example>
      </div>
    </Group>
  );
}

// --- ItemDetails ---------------------------------------------------------------------------

function captions(source: Item["source"], label: string | null) {
  const caption = { source, source_label: label };
  return { source, caption: sourceCaption(caption), savedFrom: savedFromLine(caption) };
}

/** A Swatchbook item as the screen holds it; demo ids, so nothing here matches the store. */
function bookItem(fields: Partial<BookItem> & Pick<BookItem, "id" | "kind">): BookItem {
  return {
    title: null,
    note: null,
    altText: null,
    ...captions("upload", null),
    sourceHref: null,
    site: null,
    color: null,
    imageSrc: null,
    palette: [],
    needsPalette: false,
    tags: [],
    sketch: null,
    tableWidth: 180,
    tableHeight: 225,
    x: 0,
    y: 0,
    rotation: 0,
    projectIds: [],
    created_at: "2026-09-28T10:30:00+05:30",
    ...fields,
  };
}

const AJRAK = bookItem({
  id: "demo-details-ajrak",
  kind: "image",
  title: "Ajrak, madder and indigo",
  altText: "A cut-out of a dress in madder red, block-printed with pale rings, with an indigo line at the waist.",
  note: "The border repeat could become the hem band.",
  ...captions("web", "en.wikipedia.org"),
  sourceHref: "https://en.wikipedia.org/wiki/Ajrak",
  site: "en.wikipedia.org",
  imageSrc: CUTOUT_DRESS,
  palette: MONSOON_PRINT,
});

const WEAVER_NOTE = bookItem({
  id: "demo-details-note",
  kind: "note",
  note: "Ask the weaver in Kanchipuram about a 60s count for the yoke.\nBring the madder swatch.",
  ...captions("share_sheet", null),
});

const LATERITE = bookItem({
  id: "demo-details-laterite",
  kind: "image",
  title: "Laterite wall after rain",
  ...captions("camera", "Fort Kochi"),
  imageSrc: TEST_STRIPES,
  palette: [COLORS.laterite, COLORS.rust, COLORS.wetStone, COLORS.sand],
});

/** Saves after a moment, as the Swatchbook's editItemDetails would, or fails with its sentence. */
function useDemoDetails(initial: BookItem, fail: boolean) {
  const [item, setItem] = useState(initial);
  const [editing, setEditing] = useState(false);
  const saving = useRef(false);

  async function save(details: ItemDetailsValue): Promise<string | null> {
    saving.current = true;
    await wait(700);
    saving.current = false;
    if (fail) return SAVE_FAILED;
    setItem((current) => ({ ...current, ...details }));
    return null;
  }

  return { item, editing, setEditing, save, saving };
}

function DetailColumnDemo({ initial, fail = false }: { initial: BookItem; fail?: boolean }) {
  const { item, editing, setEditing, save } = useDemoDetails(initial, fail);
  return (
    <div className="flex w-full max-w-[320px] flex-col gap-4 border border-line bg-card p-5">
      {/* The picture at the top of the column, as SwatchDetail's DetailPicture draws it: a
          stored picture on paper-2, a note's text on its own color (hidden while that text is
          edited). */}
      {item.kind === "note" ? (
        editing ? null : (
          <p className="border border-line bg-note p-4.5 text-16 leading-[1.5] whitespace-pre-line text-ink">{item.note}</p>
        )
      ) : item.imageSrc ? (
        // A generated test picture (a data URL), which next/image cannot load.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.imageSrc} alt={item.altText ?? itemLabel(item)} className="h-[200px] w-full shrink-0 bg-paper-2 object-cover" />
      ) : null}
      <ItemDetails item={item} showHeading editing={editing} onEditingChange={setEditing} onSave={save} />
    </div>
  );
}

function DetailSheetDemo({ initial }: { initial: BookItem }) {
  const { item, editing, setEditing, save, saving } = useDemoDetails(initial, false);
  const [open, setOpen] = useState(false);

  // As the Swatchbook does: Escape while editing cancels the edit (or waits for a save
  // already sent) and keeps the sheet open; the next Escape closes it.
  function onEscapeKeyDown(event: KeyboardEvent) {
    if (!editing) return;
    event.preventDefault();
    if (!saving.current) setEditing(false);
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setEditing(false);
      }}
      size="md"
      title={<span className="min-w-0 wrap-break-word">{detailTitle(item)}</span>}
      description={<SourceLine item={item} />}
      onEscapeKeyDown={onEscapeKeyDown}
      trigger={
        <Button variant="outline" size="md" className="self-start">
          Open the details sheet
        </Button>
      }
    >
      <ItemDetails item={item} showHeading={false} editing={editing} onEditingChange={setEditing} onSave={save} />
    </Sheet>
  );
}

function ItemDetailsDemo() {
  return (
    <Group
      title="Item details"
      note="The pencil (or Edit details in the sheet) swaps the words for a small form. Escape or Cancel puts them back and focus returns to the pencil; Cmd or Ctrl + Enter saves from a text area. Saves here keep the words in this page only."
    >
      <div className={EXAMPLES}>
        <Example label="Detail column, a picture with its source link">
          <DetailColumnDemo initial={AJRAK} />
        </Example>
        <Example label="Detail column, a note (edited as its text alone)">
          <DetailColumnDemo initial={WEAVER_NOTE} />
        </Example>
        <Example label="Saving fails: the sentence shows over the buttons">
          <DetailColumnDemo initial={LATERITE} fail />
        </Example>
        <Example label="The sheet below xl, with Sheet's onEscapeKeyDown">
          <p className="max-w-[320px] text-14 text-ink-2">
            Press Edit details, then Escape: the edit is cancelled and the sheet stays open. Escape again closes it.
          </p>
          <DetailSheetDemo initial={AJRAK} />
        </Example>
      </div>
    </Group>
  );
}

export function CaptureSection() {
  return (
    <section aria-labelledby="capture-section-title" className="flex flex-col gap-12">
      <h2 id="capture-section-title" className="font-serif text-34">
        Palette tags, save to and item details
      </h2>
      <PaletteTagsDemo />
      <SaveToDemo />
      <ItemDetailsDemo />
    </section>
  );
}

"use client";

import { ImagePlus, Link2 } from "lucide-react";
import Image from "next/image";
import { useRef, useState, type ChangeEvent, type Ref } from "react";
import { Tag } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";
import { Field, Select } from "@/components/ui/Field";
import { GarmentFlat } from "@/components/ui/GarmentPlaceholder";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { strokeOn } from "@/lib/color";
import type { StudioProjectRef } from "@/lib/data/studio";
import { CutoutPanel } from "./CutoutPanel";
import { DeleteItemConfirm } from "./DeleteItemConfirm";
import { ItemDetails, type ItemDetailsValue } from "./ItemDetails";
import { autoTags, isSomeday, itemLabel, type BookItem } from "./model";
import type { CutoutControls } from "./useCutouts";

// The selected card's details (Swatchbook.dc.html:76-107): the picture, title and where it
// came from (linked to the page it was saved from), the student's note and "Edit details"
// (ItemDetails), its tags, its palette, "Add to project" and "Looks similar". The same
// content sits in the 340px column from xl and in a sheet below it. A link saved without its
// picture shows its site and "Add the picture". The Swatchbook saves every change
// (editItemDetails, attachImage, addItemToProject or setSomeday) and confirms it.
//
// Round 3: a stored photo can have its background removed ("Background", CutoutPanel); with
// a cut-out the picture shows it, with a switch back to the original. An item in Someday
// says so and can be taken out. The last row deletes it (DeleteItemConfirm).

export { detailSource, detailTitle } from "./model";

/** The "Someday" choice in "Add to project"; the rest are project ids. */
export const SOMEDAY = "someday";

/** A link saved without its picture: the site, and a way to add the picture. */
function LinkPicture({ item, onAttach }: { item: BookItem; onAttach: (file: File) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function chosen(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busy) return;
    setBusy(true);
    await onAttach(file);
    setBusy(false);
  }

  return (
    <div className="flex h-[200px] shrink-0 flex-col items-center justify-center gap-2 bg-paper-2 px-4 text-center">
      <Link2 size={18} strokeWidth={1.75} aria-hidden className="text-ink-2" />
      {item.site ? <span className="text-14 wrap-anywhere text-ink-2">{item.site}</span> : null}
      <Button
        variant="quiet"
        size="sm"
        icon={ImagePlus}
        className="mt-1"
        aria-disabled={busy || item.saving || undefined}
        onClick={() => input.current?.click()}
      >
        {busy ? "Saving the picture" : "Add the picture"}
      </Button>
      <input ref={input} type="file" accept="image/*" hidden onChange={chosen} />
    </div>
  );
}

/** The 200px picture at the top: the image, the sketch outline, a link's site, or the note itself. */
function DetailPicture({
  item,
  cutoutSrc,
  onAttach,
}: {
  item: BookItem;
  /** The cut-out to show over the photo, when it has one. */
  cutoutSrc: string | null;
  onAttach: (file: File) => Promise<void>;
}) {
  if (item.kind === "note") {
    return (
      <p className="border border-line bg-note p-4.5 text-16 leading-[1.5] whitespace-pre-line wrap-anywhere text-ink">
        {item.note}
      </p>
    );
  }
  if (item.kind === "link" && !item.imageSrc) return <LinkPicture item={item} onAttach={onAttach} />;
  if (item.imageSrc && cutoutSrc) return <CutoutPicture item={item} cutoutSrc={cutoutSrc} />;
  return (
    <div
      className="relative h-[200px] shrink-0 overflow-hidden bg-paper-2 forced-color-adjust-none"
      // A stored picture sits on the neutral backdrop; only an item without one is its color.
      style={item.color && !item.imageSrc ? { backgroundColor: item.color } : undefined}
    >
      {item.imageSrc ? (
        // The stored image, or a picture just dropped on the page (an object URL) while it
        // uploads. Eager: it only renders with the panel open, so it is always in view. Named
        // by the student's description of it, else its title or caption.
        <Image
          src={item.imageSrc}
          alt={item.altText ?? itemLabel(item)}
          fill
          unoptimized
          loading="eager"
          sizes="340px"
          className="object-cover"
        />
      ) : item.sketch ? (
        <GarmentFlat
          garment={item.sketch}
          detail={false}
          strokeWidth={1.2}
          tone={item.color && strokeOn(item.color) === "light" ? "light" : "ink"}
          className="absolute inset-0 m-auto h-[150px] w-auto"
        />
      ) : null}
    </div>
  );
}

const CUTOUT_VIEWS = [
  { value: "cutout", label: "Without background" },
  { value: "original", label: "Original" },
] as const;

/** A photo with a cut-out: the cut-out, whole, on the neutral backdrop, with a switch to the original. */
function CutoutPicture({ item, cutoutSrc }: { item: BookItem; cutoutSrc: string }) {
  const [view, setView] = useState<"cutout" | "original">("cutout");
  const showCutout = view === "cutout";
  return (
    <div className="flex flex-col gap-2">
      <div className="relative h-[200px] shrink-0 overflow-hidden bg-paper-2">
        <Image
          key={showCutout ? cutoutSrc : item.imageSrc}
          src={showCutout ? cutoutSrc : (item.imageSrc as string)}
          alt={
            showCutout
              ? `${item.altText ?? itemLabel(item)}, background removed`
              : (item.altText ?? itemLabel(item))
          }
          fill
          unoptimized
          loading="eager"
          sizes="340px"
          className={showCutout ? "object-contain p-3" : "object-cover"}
        />
      </div>
      <SegmentedControl
        aria-label="Picture"
        size="sm"
        options={CUTOUT_VIEWS}
        value={view}
        onValueChange={setView}
        className="self-start"
      />
    </div>
  );
}

/** "Waiting in Someday", with the way out of it. */
function SomedayRow({ onTakeOut }: { onTakeOut: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-14 text-ink-2">Waiting in Someday.</p>
      <Button variant="quiet" size="sm" onClick={onTakeOut}>
        Take out of Someday
      </Button>
    </div>
  );
}

/** A 13px ink-2 label over a block of the panel. */
function BlockLabel({ children }: { children: string }) {
  return <h3 className="text-13 font-normal text-ink-2">{children}</h3>;
}

interface AddToProjectProps {
  projects: readonly StudioProjectRef[];
  onAdd: (target: string) => void;
}

/**
 * A select and an "Add" button: choosing a project does nothing by itself, the button adds.
 * Keyed by the item where it is used, so the choice starts over for each card.
 */
function AddToProject({ projects, onAdd }: AddToProjectProps) {
  const [target, setTarget] = useState("");
  return (
    <div className="flex items-end gap-2">
      <Field label="Add to project" className="min-w-0 flex-1">
        <Select value={target} onChange={(event) => setTarget(event.target.value)}>
          <option value="" disabled>
            Choose a project
          </option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.title}
            </option>
          ))}
          <option value={SOMEDAY}>Someday</option>
        </Select>
      </Field>
      {/* The 40px button centered on the 44px select. */}
      <span className="flex h-11 shrink-0 items-center">
        <Button
          variant="outline"
          size="sm"
          aria-disabled={!target}
          onClick={() => {
            if (!target) return;
            onAdd(target);
            setTarget("");
          }}
        >
          Add
        </Button>
      </span>
    </div>
  );
}

export interface SwatchDetailProps {
  item: BookItem;
  /**
   * Which card this is, steady while a dropped picture's id changes to its saved one, so
   * "Add to project" keeps its choice and focus then. Defaults to the item's id.
   */
  selectionKey?: string;
  /** Up to four other images sharing its colors (looksSimilar). */
  similar: readonly BookItem[];
  projects: readonly StudioProjectRef[];
  onAdd: (item: BookItem, target: string) => void;
  onSelectSimilar: (id: string) => void;
  /**
   * Show the title and source line. The detail column does; the sheet shows them as its own
   * title and description instead.
   */
  showHeading: boolean;
  headingRef?: Ref<HTMLHeadingElement>;
  /** "Edit details" is open for this card. */
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  /** Saves the title, description and note: null once saved, else why not. */
  onSaveDetails: (item: BookItem, details: ItemDetailsValue) => Promise<string | null>;
  /** "Add the picture" on a link saved without one. */
  onAttach: (item: BookItem, file: File) => Promise<void>;
  /** Its colors are being read right now (the Swatchbook's fill-in pass). */
  readingColors: boolean;
  /** Background removal (useCutouts). */
  cutouts: CutoutControls;
  /** "Take out of Someday". */
  onSomeday: (item: BookItem, someday: boolean) => void;
  /** The delete confirm is showing for this card. */
  askingDelete: boolean;
  onAskingDeleteChange: (asking: boolean) => void;
  onDelete: (item: BookItem) => void;
}

export function SwatchDetail({
  item,
  selectionKey,
  similar,
  projects,
  onAdd,
  onSelectSimilar,
  showHeading,
  headingRef,
  editing,
  onEditingChange,
  onSaveDetails,
  onAttach,
  readingColors,
  cutouts,
  onSomeday,
  askingDelete,
  onAskingDeleteChange,
  onDelete,
}: SwatchDetailProps) {
  const tags = autoTags(item);
  const palette = item.palette.slice(0, 4);
  const key = selectionKey || item.id;
  const cutoutSrc = item.kind === "image" && item.imageSrc ? cutouts.cutoutOf(item) : null;
  // A stored photo (not one still uploading) can have its background removed.
  const cuttable = item.kind === "image" && Boolean(item.imageSrc) && !item.saving;

  return (
    <>
      <DetailPicture
        key={`picture-${key}`}
        item={item}
        cutoutSrc={cutoutSrc}
        onAttach={(file) => onAttach(item, file)}
      />

      <ItemDetails
        key={`details-${key}`}
        item={item}
        showHeading={showHeading}
        headingRef={headingRef}
        editing={editing}
        onEditingChange={onEditingChange}
        onSave={(details) => onSaveDetails(item, details)}
      />

      {tags.length > 0 ? (
        <div className="flex flex-col gap-2">
          <BlockLabel>Tagged automatically</BlockLabel>
          <ul className="flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <li key={tag}>
                <Tag>{tag}</Tag>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {palette.length > 0 ? (
        <div className="flex flex-col gap-2">
          <BlockLabel>Palette</BlockLabel>
          <ul className="flex gap-2">
            {palette.map((color) => (
              <li key={color.hex} className="flex min-w-0 flex-1 flex-col gap-1">
                <span aria-hidden="true" className="h-9 forced-color-adjust-none" style={{ backgroundColor: color.hex }} />
                <span className="font-mono text-11 text-ink wrap-anywhere">{color.name}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : readingColors ? (
        // The fill-in pass is reading this picture: the block holds its place, without shimmer.
        <div className="flex flex-col gap-2">
          <BlockLabel>Palette</BlockLabel>
          <div aria-hidden="true" className="flex gap-2">
            {[0, 1, 2, 3].map((slot) => (
              <span key={slot} className="h-9 flex-1 bg-paper-2" />
            ))}
          </div>
          <p role="status" className="text-13 text-chalk">
            Reading the colors
          </p>
        </div>
      ) : null}

      {cuttable ? <CutoutPanel item={item} cutouts={cutouts} cutoutSrc={cutoutSrc} /> : null}

      <AddToProject key={`add-${key}`} projects={projects} onAdd={(target) => onAdd(item, target)} />

      {isSomeday(item) ? <SomedayRow onTakeOut={() => onSomeday(item, false)} /> : null}

      {similar.length > 0 ? (
        <div className="flex flex-col gap-2">
          <BlockLabel>Looks similar</BlockLabel>
          <ul className="flex gap-2">
            {similar.map((other) => (
              <li key={other.id} className="flex-1">
                <button
                  type="button"
                  aria-label={`Show ${itemLabel(other)}`}
                  title={itemLabel(other)}
                  onClick={() => onSelectSimilar(other.id)}
                  className="relative block h-16 w-full cursor-pointer overflow-hidden bg-paper-2 transition-shadow forced-color-adjust-none hover:ring-2 hover:ring-ink"
                  style={other.color && !other.imageSrc ? { backgroundColor: other.color } : undefined}
                >
                  {other.imageSrc ? (
                    // Eager, as the picture above: the tiles only render with the panel open.
                    <Image
                      src={other.imageSrc}
                      alt=""
                      fill
                      unoptimized
                      loading="eager"
                      sizes="80px"
                      className="object-cover"
                    />
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <DeleteItemConfirm
        key={`delete-${key}`}
        item={item}
        asking={askingDelete}
        onAskingChange={onAskingDeleteChange}
        onDelete={onDelete}
      />
    </>
  );
}

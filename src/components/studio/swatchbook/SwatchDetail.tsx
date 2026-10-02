"use client";

import Image from "next/image";
import { useState, type Ref } from "react";
import { Tag } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";
import { Field, Select } from "@/components/ui/Field";
import { GarmentFlat } from "@/components/ui/GarmentPlaceholder";
import { strokeOn } from "@/lib/color";
import { STUDIO_TIME_ZONE } from "@/lib/dates";
import type { StudioProjectRef } from "@/lib/data/studio";
import { autoTags, itemLabel, type BookItem } from "./model";

// The selected card's details (Swatchbook.dc.html:76-107): the picture, title and where it
// came from, its tags, its palette, "Add to project" and "Looks similar". The same content
// sits in the 340px column from xl and in a sheet below it. "Add to project" is saved by the
// Swatchbook (addItemToProject, or the "Someday" tag), which confirms it in a toast.

/** The "Someday" choice in "Add to project"; the rest are project ids. */
export const SOMEDAY = "someday";

/** The 200px picture at the top: the image, the sketch outline, or the note itself. */
function DetailPicture({ item }: { item: BookItem }) {
  if (item.kind === "note") {
    return (
      <p className="border border-line bg-note p-4.5 text-16 leading-[1.5] whitespace-pre-line text-ink">
        {item.note}
      </p>
    );
  }
  return (
    <div
      className="relative h-[200px] shrink-0 overflow-hidden bg-paper-2 forced-color-adjust-none"
      style={item.color ? { backgroundColor: item.color } : undefined}
    >
      {item.imageSrc ? (
        // The stored image, or a picture just dropped on the page (an object URL) while it
        // uploads. Eager: it only renders with the panel open, so it is always in view.
        <Image
          src={item.imageSrc}
          alt={itemLabel(item)}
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
}: SwatchDetailProps) {
  const tags = autoTags(item);
  const palette = item.palette.slice(0, 4);

  return (
    <>
      <DetailPicture item={item} />

      {showHeading ? (
        <div className="flex flex-col gap-1">
          {/* Focusable from script only: "Looks similar" moves focus here after switching cards. */}
          <h2 ref={headingRef} tabIndex={-1} className="text-18 font-semibold text-ink outline-offset-2">
            {detailTitle(item)}
          </h2>
          <p className="text-14 text-ink-2">{detailSource(item)}</p>
        </div>
      ) : null}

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
      ) : null}

      <AddToProject key={selectionKey || item.id} projects={projects} onAdd={(target) => onAdd(item, target)} />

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
                  style={other.color ? { backgroundColor: other.color } : undefined}
                >
                  {other.imageSrc ? (
                    <Image src={other.imageSrc} alt="" fill unoptimized sizes="80px" className="object-cover" />
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}

/** The panel and sheet title: the item title or caption; a note is "Note". */
export function detailTitle(item: BookItem): string {
  return item.kind === "note" ? "Note" : (item.title ?? item.caption);
}

/** The line under the title: where it came from; for a note, the day it was written. */
export function detailSource(item: BookItem): string {
  if (item.kind !== "note") return item.savedFrom;
  const day = new Date(item.created_at).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: STUDIO_TIME_ZONE,
  });
  return `Written on ${day}`;
}

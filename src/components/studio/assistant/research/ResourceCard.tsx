"use client";

import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { makerLine, MAKER_NOT_RECORDED } from "@/lib/research/credit";
import { cardLabel, dataLine } from "@/lib/research/labels";
import type { Resource, ResourceDraft } from "@/lib/research/types";
import { cx } from "@/lib/cx";
import { ResourceImage } from "./ResourceImage";
import { SaveButton } from "./SaveButton";
import type { SaveState } from "./useResourceSaves";

// One research resource as a card (the research judge report §1.2): built only from the
// record. The picture first and whole (objects are never cropped), then what kind of thing it
// is and where it stands (museum record, community upload, GI registry), its title, date,
// place and accession as data, its maker exactly as recorded ("Maker not recorded" when the
// record says nothing), its source and licence, "Design © its maker" where a photograph's
// licence would not cover the design, and Save and Open. Papers, books and craft-list rows are
// typographic. The title opens the full record (credit line, citation, how to credit).

export interface ResourceCardProps {
  resource: Resource | ResourceDraft;
  /** Absent while cards still stream in (no id yet): no Save then. */
  saveState?: SaveState;
  onSave?: (resource: Resource) => void;
  onOpenDetail?: (resource: Resource) => void;
  /** "wide" in the full view: a little more room for the source line. */
  size?: "drawer" | "wide";
  className?: string;
}

function isRanked(resource: Resource | ResourceDraft): resource is Resource {
  return "id" in resource && typeof (resource as Resource).id === "string";
}

/** The card's people line: makers as recorded, authors, or the channel. */
function peopleLine(resource: Resource | ResourceDraft): string | null {
  const extra = resource.extra;
  if (extra?.type === "paper" || extra?.type === "book") return extra.authors.length > 0 ? extra.authors.join(", ") : null;
  if (extra?.type === "video") return extra.channel;
  if (resource.kind === "object") return makerLine(resource.makers);
  // A craft-list row merged with its record carries the record's makers (the artisan's name).
  if (resource.kind === "image" || resource.kind === "craft") return resource.makers.length > 0 ? makerLine(resource.makers) : null;
  return null;
}

export function ResourceCard({ resource, saveState, onSave, onOpenDetail, size = "drawer", className }: ResourceCardProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const ranked = isRanked(resource) ? resource : null;
  const showImage = resource.image && !imageFailed;
  const typographic = !showImage;
  const data = dataLine(resource);
  const people = peopleLine(resource);
  const craft = resource.extra?.type === "craft" ? resource.extra : null;
  const book = resource.extra?.type === "book" ? resource.extra : null;
  const text = resource.extra?.type === "text" ? resource.extra : null;

  const title = (
    <h4 className={cx("font-semibold leading-[1.35] break-words", size === "wide" ? "text-14" : "text-13")}>
      {ranked && onOpenDetail ? (
        <button type="button" onClick={() => onOpenDetail(ranked)} className="touch-target cursor-pointer text-left hover:underline">
          {resource.title}
        </button>
      ) : (
        resource.title
      )}
    </h4>
  );

  return (
    <article
      data-card
      aria-label={resource.title}
      className={cx("flex min-w-0 flex-col gap-1", typographic && "border border-line bg-paper px-2.5 py-2.5", className)}
    >
      {showImage && resource.image ? (
        <ResourceImage image={resource.image} alt={resource.title} use={size === "wide" ? "display" : "thumb"} onFail={() => setImageFailed(true)} className="mb-1" />
      ) : null}
      <span className="text-11 text-ink-2">{cardLabel(resource)}</span>
      {title}
      {data ? <p className="font-mono text-11 leading-[1.4] break-words text-ink-2">{data}</p> : null}
      {people ? (
        <p className={cx("text-12 leading-[1.4] break-words", people === MAKER_NOT_RECORDED ? "text-chalk" : "text-ink-2")}>{people}</p>
      ) : null}
      {craft?.quote && !craft.gi ? (
        <p className="line-clamp-4 border-l-2 border-line pl-2 text-12 leading-[1.45] text-ink">{craft.quote}</p>
      ) : null}
      {text && resource.snippet ? <p className="line-clamp-3 text-12 leading-[1.45] text-ink-2">{resource.snippet}</p> : null}
      {craft?.gi ? <p className="text-12 leading-[1.4] text-ink-2">Registered geographical indication, {craft.region}</p> : null}
      {craft?.conflictNote ? <p className="text-12 font-semibold text-ink">Sources differ</p> : null}
      {book ? <p className="text-12 leading-[1.4] text-ink-2">{book.availability}</p> : null}
      <p className="text-12 leading-[1.4] break-words text-ink-2">
        {text?.foundVia ? `Found on ${text.site}` : resource.sourceName}
      </p>
      <p className="text-11 leading-[1.4] text-chalk">{resource.licence.label}</p>
      {resource.designNote ? <p className="text-11 leading-[1.4] text-chalk">{resource.designNote}</p> : null}
      <div className="flex flex-wrap items-center gap-x-3">
        {ranked && onSave ? <SaveButton resource={ranked} state={saveState} onSave={onSave} /> : null}
        <a
          href={resource.pageUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="touch-target inline-flex h-9 items-center gap-0.5 text-13 font-semibold text-indigo hover:text-indigo-hover hover:underline"
        >
          Open
          <ExternalLink size={13} strokeWidth={1.75} aria-hidden className="ml-0.5" />
          <span className="sr-only">{resource.title} on {resource.sourceName}, in a new tab</span>
        </a>
      </div>
    </article>
  );
}

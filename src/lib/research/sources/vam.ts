import { craftSpellingsIn, hasPhrase, KNOWN_PLACES, spellingsIn } from "../aliases";
import { cleanMakers, makerLine } from "../credit";
import { apiJson, query } from "../http";
import { licence } from "../licence";
import type { ResourceDraft } from "../types";
import { arr, designNoteFor, obj, str, yearsOf } from "./shared";
import { queryFor, stamp, type Found, type SourceAdapter } from "./types";

// The Victoria and Albert Museum's collections API v2 (no key; the archives report §5): the best
// free source for Indian textiles, and it names artisans. Its terms (September 2026): non-
// commercial personal and educational use, nothing kept more than four weeks (so the cache and
// the runs are 28 days), its image address used rather than a copy (cards hotlink the IIIF image;
// a save takes the web page's preview), at most 3,000 calls a day and one a second (paced in
// http.ts, budgeted at 2,800). Passages come from the server-rendered web page, not the API.

export const VAM_CACHE_DAYS = 28;

/** V&A place ids (from its clusters endpoint): India and Tamil Nadu. */
const PLACE_IDS: Readonly<Record<string, string>> = { India: "x29790", "Tamil Nadu": "x29843" };

const VAM_RIGHTS = "© Victoria and Albert Museum, London";

/** The V&A place id for a plan's place: Tamil Nadu's own, India's for any other Indian place, else none. */
export function vamPlaceId(place: string): string | null {
  if (PLACE_IDS[place]) return PLACE_IDS[place];
  const known = KNOWN_PLACES.find((candidate) => candidate.name.toLowerCase() === place.toLowerCase());
  if (known?.region === "Tamil Nadu") return PLACE_IDS["Tamil Nadu"];
  return known?.india ? PLACE_IDS.India : null;
}

export function vamCard(record: Record<string, unknown>, now: number): ResourceDraft | null {
  const id = str(record.systemNumber);
  if (!id || !/^[A-Z0-9]+$/i.test(id)) return null;
  const objectType = str(record.objectType);
  const title = str(record._primaryTitle) ?? objectType;
  if (!title) return null;
  const maker = obj(record._primaryMaker);
  const makers = cleanMakers([{ name: str(maker.name), role: str(maker.association) }]);
  const date = str(record._primaryDate);
  const years = yearsOf(date);
  const images = obj(record._images);
  const base = str(images._iiif_image_base_url);
  const image =
    base && /^https:\/\/framemark\.vam\.ac\.uk\//.test(base)
      ? {
          display: `${base}full/!800,800/0/default.jpg`,
          thumb: `${base}full/!400,400/0/default.jpg`,
          width: null,
          height: null,
          hotlinkOnly: true,
          saveVia: "page_preview" as const,
          saveSrc: null,
        }
      : null;
  const accession = str(record.accessionNumber);
  const place = str(record._primaryPlace);
  const heading = title === objectType || !objectType ? title : `${title} (${objectType})`;
  return {
    ref: `vam:${id}`,
    source: "vam",
    sourceName: "Victoria and Albert Museum",
    kind: "object",
    tier: "museum",
    access: "free",
    title: heading,
    makers,
    date,
    dateRange: years,
    place,
    techniques: [],
    materials: [],
    creditLine: `${heading}, ${makerLine(makers)}${date ? `, ${date}` : ""}. ${VAM_RIGHTS}${accession ? `, ${accession}` : ""}.`,
    licence: licence("museum_terms", { label: "© V&A, non-commercial, view only" }),
    designNote: designNoteFor(objectType, makers, years?.to ?? null),
    image,
    pageUrl: `https://collections.vam.ac.uk/item/${id}/`,
    // The search answers no description; the passages come from the object's web page.
    snippet: null,
    extra: { type: "object", objectType, accession, culture: null },
    readable: true,
    ...stamp(now, VAM_CACHE_DAYS),
  };
}

export const vamSource: SourceAdapter = {
  id: "vam",
  label: "V&A",
  wants: (_plan, scope) => scope === "all" || scope === "objects" || scope === "images",
  async search(ctx) {
    const q = queryFor(ctx.plan, "museums");
    // A place filter only helps a generic query ("block printed" in Tamil Nadu); a named craft
    // is found by its own name (a place filter cut "toda" to one record).
    const placeId = ctx.plan.place && spellingsIn(q).length === 0 ? vamPlaceId(ctx.plan.place) : null;
    const search = async (words: string) => {
      const url = `https://api.vam.ac.uk/v2/objects/search?${query({
        q: words,
        images_exist: 1,
        page_size: Math.min(15, ctx.limit),
        id_place: placeId,
        year_made_from: ctx.plan.dateFrom,
        year_made_to: ctx.plan.dateTo,
      })}`;
      return arr(obj(await apiJson({ source: "vam", url, signal: ctx.signal, cacheDays: VAM_CACHE_DAYS, budget: "vam" }, ctx.http)).records);
    };
    let records = await search(q);
    // The V&A matches every word: a long query that finds nothing is asked again with the craft's
    // own name ("Kanchipuram silk korvai" finds nothing, "kanchipuram" finds the saris).
    if (records.length === 0 && q.split(/\s+/).length > 1) {
      const craft = craftSpellingsIn(ctx.question)
        .map((group) => group.find((spelling) => hasPhrase(ctx.question, spelling)) ?? group[0])[0];
      const narrower = craft ?? ctx.plan.mustTerms[0];
      if (narrower && narrower.toLowerCase() !== q.toLowerCase()) records = await search(narrower);
    }
    return records
      .map((record) => vamCard(obj(record), ctx.now))
      .filter((draft): draft is ResourceDraft => draft !== null)
      .map((draft): Found => ({ draft, trusted: true }));
  },
};

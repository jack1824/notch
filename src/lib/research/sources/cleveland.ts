import { cleanMakers, clipText, httpsUrl, makerLine } from "../credit";
import { apiJson, query } from "../http";
import { licence, saveViaFor } from "../licence";
import type { ResourceDraft } from "../types";
import { arr, designNoteFor, num, obj, str } from "./shared";
import { queryFor, stamp, type Found, type SourceAdapter } from "./types";

// The Cleveland Museum of Art's Open Access API (no key). Every image it serves is CC0 (only
// artworks with share_license_status CC0 carry images), and its description texts are CC0 too,
// so a description is sent to the writer as a passage straight from the record (no page read).

const FIELDS =
  "id,title,creators,culture,creation_date,creation_date_earliest,creation_date_latest,technique,type,images,url,share_license_status,wall_description,description,creditline,accession_number";

export function clevelandCard(record: Record<string, unknown>, now: number): { draft: ResourceDraft; text: string | null } | null {
  const id = num(record.id);
  const title = str(record.title);
  const pageUrl = httpsUrl(str(record.url));
  if (!id || !title || !pageUrl) return null;
  const cc0 = record.share_license_status === "CC0";
  const makers = cleanMakers(arr(record.creators).map((creator) => ({ name: str(obj(creator).description), role: str(obj(creator).role) })));
  const culture = arr(record.culture).map(str).find(Boolean) ?? null;
  const date = str(record.creation_date);
  const from = num(record.creation_date_earliest);
  const to = num(record.creation_date_latest);
  const web = obj(obj(record.images).web);
  const src = httpsUrl(str(web.url));
  const imageSrc = cc0 && src && new URL(src).hostname === "openaccess-cdn.clevelandart.org" ? src : null;
  const text = str(record.wall_description) ?? str(record.description);
  const type = str(record.type);
  const credit = str(record.creditline);
  const code = cc0 ? "CC0" : "InC";
  const draft: ResourceDraft = {
    ref: `cma:${id}`,
    source: "cleveland",
    sourceName: "Cleveland Museum of Art",
    kind: "object",
    tier: "museum",
    access: "free",
    title,
    makers,
    date,
    dateRange: from !== null || to !== null ? { from, to } : null,
    place: culture,
    techniques: [str(record.technique)].filter((value): value is string => value !== null),
    materials: [],
    creditLine: `${title}, ${makerLine(makers)}${date ? `, ${date}` : ""}. Cleveland Museum of Art${credit ? `, ${credit}` : ""}.`,
    licence: cc0 ? licence("CC0") : licence("InC", { label: "In copyright, view on the museum's site" }),
    designNote: designNoteFor(type, makers, to),
    image: imageSrc
      ? {
          display: imageSrc,
          thumb: imageSrc,
          width: num(web.width),
          height: num(web.height),
          hotlinkOnly: false,
          saveVia: saveViaFor("cleveland", code, true),
          saveSrc: imageSrc,
        }
      : null,
    pageUrl,
    snippet: clipText(text, 300),
    extra: { type: "object", objectType: type, accession: str(record.accession_number), culture },
    readable: false,
    ...stamp(now, 7),
  };
  return { draft, text: cc0 ? text : null };
}

export const clevelandSource: SourceAdapter = {
  id: "cleveland",
  label: "Cleveland Museum of Art",
  wants: (_plan, scope) => scope === "all" || scope === "objects" || scope === "images",
  async search(ctx) {
    const url = `https://openaccess-api.clevelandart.org/api/artworks/?${query({
      q: queryFor(ctx.plan, "museums"),
      has_image: 1,
      limit: Math.min(12, ctx.limit),
      created_after: ctx.plan.dateFrom,
      created_before: ctx.plan.dateTo,
      fields: FIELDS,
    })}`;
    const data = obj(await apiJson({ source: "cleveland", url, signal: ctx.signal, cacheDays: 7 }, ctx.http));
    const found: Found[] = [];
    for (const record of arr(data.data)) {
      const card = clevelandCard(obj(record), ctx.now);
      if (!card) continue;
      found.push({
        draft: card.draft,
        passage: card.text ? { text: card.text, kind: "museum_record", licence: "CC0", page: null } : undefined,
      });
    }
    return found;
  },
};

import { cleanMakers, httpsUrl, makerLine } from "../credit";
import { apiJson, query } from "../http";
import { licence, saveViaFor } from "../licence";
import type { ResourceDraft } from "../types";
import { arr, designNoteFor, num, obj, str } from "./shared";
import { queryFor, stamp, type Found, type SourceAdapter } from "./types";

// The Metropolitan Museum of Art's collection API (no key). Search moved to v1.1 on 2026-10-01
// (v1 search answers 410); object records stay at v1. Its search matches loosely ("ajrakh block
// print" gave 12,111 hits), so the relevance filter in ./relevance.ts keeps only records that
// carry a must-term. Public-domain objects have CC0 images that may be saved; others show no
// picture ("Image on The Met's site"). Met web pages refuse server fetches (429), so a card is
// never read for passages and a save never depends on the page.

const DETAILS = 8;

export function metCard(record: Record<string, unknown>, now: number): ResourceDraft | null {
  const id = num(record.objectID);
  const title = str(record.title);
  const pageUrl = httpsUrl(str(record.objectURL)) ?? (id ? `https://www.metmuseum.org/art/collection/search/${id}` : null);
  if (!id || !title || !pageUrl) return null;
  const isPublicDomain = record.isPublicDomain === true;
  const makers = cleanMakers([{ name: str(record.artistDisplayName), role: str(record.artistRole) }]);
  const date = str(record.objectDate);
  const from = num(record.objectBeginDate);
  const to = num(record.objectEndDate);
  const small = httpsUrl(str(record.primaryImageSmall));
  const imageSrc = isPublicDomain && small && new URL(small).hostname === "images.metmuseum.org" ? small : null;
  const code = isPublicDomain ? "CC0" : "InC";
  const place = [str(record.city), str(record.country)].filter(Boolean).join(", ") || str(record.culture);
  const objectName = str(record.objectName);
  const medium = str(record.medium);
  const tags = arr(record.tags)
    .map((tag) => str(obj(tag).term))
    .filter((term): term is string => term !== null);
  const credit = str(record.creditLine);
  return {
    ref: `met:${id}`,
    source: "met",
    sourceName: "The Metropolitan Museum of Art",
    kind: "object",
    tier: "museum",
    access: "free",
    title,
    makers,
    date,
    dateRange: from !== null || to !== null ? { from, to } : null,
    place,
    techniques: [medium, str(record.classification)].filter((value): value is string => value !== null),
    materials: tags.slice(0, 6),
    creditLine: `${title}, ${makerLine(makers)}${date ? `, ${date}` : ""}. The Metropolitan Museum of Art${credit ? `, ${credit}` : ""}.`,
    licence: isPublicDomain ? licence("CC0", { label: "Public domain, CC0" }) : licence("InC", { label: "In copyright, view on The Met's site" }),
    designNote: designNoteFor(objectName, makers, to),
    image: imageSrc
      ? { display: imageSrc, thumb: imageSrc, width: null, height: null, hotlinkOnly: false, saveVia: saveViaFor("met", code, true), saveSrc: imageSrc }
      : null,
    pageUrl,
    snippet: null,
    extra: { type: "object", objectType: objectName, accession: str(record.accessionNumber), culture: str(record.culture) },
    readable: false,
    ...stamp(now, 7),
  };
}

export const metSource: SourceAdapter = {
  id: "met",
  label: "The Met",
  wants: (_plan, scope) => scope === "all" || scope === "objects" || scope === "images",
  async search(ctx) {
    const q = queryFor(ctx.plan, "museums");
    const searchUrl = `https://collectionapi.metmuseum.org/public/collection/v1.1/search?${query({
      q,
      hasImages: true,
      limit: 20,
      dateBegin: ctx.plan.dateFrom,
      dateEnd: ctx.plan.dateTo,
    })}`;
    const found = obj(await apiJson({ source: "met", url: searchUrl, signal: ctx.signal, cacheDays: 7 }, ctx.http));
    const ids = arr(found.objectIDs)
      .map(num)
      .filter((id): id is number => id !== null)
      .slice(0, Math.min(DETAILS, ctx.limit));
    const records = await Promise.allSettled(
      ids.map((id) =>
        apiJson({ source: "met", url: `https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`, signal: ctx.signal, cacheDays: 7 }, ctx.http),
      ),
    );
    return records
      .flatMap((result) => (result.status === "fulfilled" ? [metCard(obj(result.value), ctx.now)] : []))
      .filter((draft): draft is ResourceDraft => draft !== null)
      .map((draft): Found => ({ draft }));
  },
};

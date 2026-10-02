import { cleanMaker, cleanMakers, clipText, httpsUrl, imageAttribution, plain } from "../credit";
import { apiJson, query } from "../http";
import { isCreativeCommons, licenceFromShortName, saveViaFor } from "../licence";
import type { ResourceDraft } from "../types";
import { arr, designNoteFor, num, obj, str, yearsOf } from "./shared";
import { queryFor, stamp, type Found, type SourceAdapter } from "./types";

// Wikimedia Commons (no key; a contact User-Agent): licensed place and process photographs
// (Chettinad, Athangudi tiles, looms). Community uploads, so they are labelled as such and rank
// below museum records (the archives report found 2026 shop uploads marked "CC0"). The picture
// is shown at a standard width (960) with its author and licence; tracking parameters are
// removed from the addresses. Only Creative Commons and public-domain files are kept.

function fileTitle(title: string): string {
  return title.replace(/^File:/i, "").replace(/\.[a-z0-9]{2,5}$/i, "").replace(/_/g, " ").trim();
}

function meta(ext: Record<string, unknown>, name: string): string | null {
  const value = str(obj(ext[name]).value);
  return value ? plain(value) : null;
}

export function commonsCard(page: Record<string, unknown>, now: number): ResourceDraft | null {
  const id = num(page.pageid);
  const title = str(page.title);
  const info = obj(arr(page.imageinfo)[0]);
  const ext = obj(info.extmetadata);
  const pageUrl = httpsUrl(str(info.descriptionurl));
  const display = httpsUrl(str(info.thumburl)) ?? httpsUrl(str(info.url));
  if (!id || !title || !pageUrl || !display) return null;
  const host = new URL(display).hostname;
  if (host !== "upload.wikimedia.org" && host !== "thumb.wikimedia.org") return null;
  const shortName = meta(ext, "LicenseShortName");
  const rights = licenceFromShortName(shortName, meta(ext, "LicenseUrl"));
  if (!isCreativeCommons(rights.code)) return null;
  const artist = meta(ext, "Artist");
  const makers = cleanMakers([{ name: artist, role: null }]);
  const date = meta(ext, "DateTimeOriginal");
  const years = yearsOf(date);
  const name = fileTitle(title);
  const description = meta(ext, "ImageDescription");
  const attribution = imageAttribution(cleanMaker(artist), shortName ?? rights.label, "Wikimedia Commons");
  return {
    ref: `commons:${id}`,
    source: "commons",
    sourceName: "Wikimedia Commons",
    kind: "image",
    tier: "community",
    access: "free",
    title: name,
    makers,
    date: date ? date.slice(0, 40) : null,
    dateRange: years,
    place: null,
    techniques: [],
    materials: [],
    creditLine: attribution,
    licence: rights,
    designNote: designNoteFor(name, [], null),
    image: {
      display,
      thumb: display,
      width: num(info.thumbwidth) ?? num(info.width),
      height: num(info.thumbheight) ?? num(info.height),
      hotlinkOnly: false,
      saveVia: saveViaFor("commons", rights.code, true),
      saveSrc: display,
    },
    pageUrl,
    snippet: clipText(description, 300),
    extra: { type: "image", attribution },
    readable: false,
    ...stamp(now, 7),
  };
}

export const commonsSource: SourceAdapter = {
  id: "commons",
  label: "Wikimedia Commons",
  wants: (plan, scope) => scope === "images" || (scope === "all" && plan.intent.some((intent) => intent !== "paper")),
  async search(ctx) {
    const url = `https://commons.wikimedia.org/w/api.php?${query({
      action: "query",
      format: "json",
      formatversion: 2,
      generator: "search",
      gsrsearch: `${queryFor(ctx.plan, "images")} filetype:bitmap`,
      gsrnamespace: 6,
      gsrlimit: Math.min(10, ctx.limit),
      prop: "imageinfo",
      iiprop: "url|size|mime|extmetadata",
      iiurlwidth: 960,
      iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|DateTimeOriginal|ImageDescription",
    })}`;
    const data = obj(await apiJson({ source: "commons", url, signal: ctx.signal, cacheDays: 7 }, ctx.http));
    return arr(obj(data.query).pages)
      .map(obj)
      .sort((a, b) => (num(a.index) ?? 0) - (num(b.index) ?? 0))
      .map((page) => commonsCard(page, ctx.now))
      .filter((draft): draft is ResourceDraft => draft !== null)
      .map((draft): Found => ({ draft }));
  },
};

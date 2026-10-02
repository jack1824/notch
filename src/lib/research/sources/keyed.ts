import { cleanMakers, clipText, httpsUrl, imageAttribution, plain } from "../credit";
import { apiJson, query } from "../http";
import { isCreativeCommons, licence, licenceFromShortName, licenceFromUri, saveViaFor } from "../licence";
import type { ResourceDraft } from "../types";
import { arr, designNoteFor, num, obj, str, yearsOf } from "./shared";
import { queryFor, stamp, type Found, type SourceAdapter } from "./types";

// The keyed sources (the research judge report §2, phase R5): YouTube (YOUTUBE_API_KEY, 100
// searches a day, budgeted at 90), Europeana (EUROPEANA_API_KEY, a personal key) and Openverse
// (OPENVERSE_CLIENT_ID and OPENVERSE_CLIENT_SECRET, a registered app). Each is skipped silently
// until its keys exist (DECISIONS.md, budget update of 2026-10-03), so a run never shows them
// as failing. Keys go in a header or in a parameter the cache key leaves out.

// ---------------------------------------------------------------------------------------
// YouTube Data API v3: process videos. Its terms: keep data at most 30 days, show its player
// and the channel's credit. A save goes through the watch page's preview.

function decodeTitle(text: string): string {
  return plain(text);
}

export function youtubeCard(item: Record<string, unknown>, now: number): ResourceDraft | null {
  const id = str(obj(item.id).videoId);
  const snippet = obj(item.snippet);
  const title = str(snippet.title);
  if (!id || !/^[A-Za-z0-9_-]{6,20}$/.test(id) || !title) return null;
  const channel = str(snippet.channelTitle) ?? "YouTube channel";
  const thumbs = obj(snippet.thumbnails);
  const thumb = httpsUrl(str(obj(thumbs.high).url) ?? str(obj(thumbs.medium).url) ?? str(obj(thumbs.default).url));
  const published = str(snippet.publishedAt)?.slice(0, 10) ?? null;
  const image = thumb && new URL(thumb).hostname === "i.ytimg.com"
    ? { display: thumb, thumb, width: null, height: null, hotlinkOnly: true, saveVia: "page_preview" as const, saveSrc: null }
    : null;
  return {
    ref: `youtube:${id}`,
    source: "youtube",
    sourceName: "YouTube",
    kind: "video",
    tier: "community",
    access: "free",
    title: decodeTitle(title),
    makers: [{ name: channel, role: "channel" }],
    date: published,
    dateRange: published ? { from: Number(published.slice(0, 4)), to: Number(published.slice(0, 4)) } : null,
    place: null,
    techniques: [],
    materials: [],
    creditLine: `${decodeTitle(title)}. ${channel}, YouTube${published ? `, ${published}` : ""}.`,
    licence: licence("unknown", { label: "YouTube video, watch on YouTube" }),
    designNote: null,
    image,
    pageUrl: `https://www.youtube.com/watch?v=${id}`,
    snippet: clipText(str(snippet.description), 300),
    extra: { type: "video", channel, published },
    readable: false,
    ...stamp(now, 7),
  };
}

export const youtubeSource: SourceAdapter = {
  id: "youtube",
  label: "YouTube",
  keys: ["YOUTUBE_API_KEY"],
  wants: (plan, scope) => scope === "watch" || (scope === "all" && plan.intent.includes("technique") && plan.queries.video !== null),
  async search(ctx) {
    const key = ctx.env.YOUTUBE_API_KEY?.trim();
    if (!key) return [];
    const url = `https://www.googleapis.com/youtube/v3/search?${query({
      part: "snippet",
      type: "video",
      videoEmbeddable: "true",
      regionCode: "IN",
      safeSearch: "strict",
      maxResults: 6,
      q: queryFor(ctx.plan, "video"),
      key,
    })}`;
    const data = obj(await apiJson({ source: "youtube", url, secretParams: ["key"], signal: ctx.signal, cacheDays: 7, budget: "youtube" }, ctx.http));
    return arr(data.items)
      .map((item) => youtubeCard(obj(item), ctx.now))
      .filter((draft): draft is ResourceDraft => draft !== null)
      .map((draft): Found => ({ draft }));
  },
};

// ---------------------------------------------------------------------------------------
// Europeana: European fashion archives and chintz ("sits"), with a rights URI on every item.

export function europeanaCard(item: Record<string, unknown>, now: number): ResourceDraft | null {
  const id = str(item.id);
  const title = arr(item.title).map(str).find(Boolean) ?? null;
  const pageUrl = httpsUrl(str(item.guid)) ?? (id ? `https://www.europeana.eu/item${id}` : null);
  if (!id || !title || !pageUrl) return null;
  const rights = licenceFromUri(arr(item.rights).map(str).find(Boolean));
  const provider = arr(item.dataProvider).map(str).find(Boolean) ?? "a Europeana partner";
  const creators = arr(item.dcCreator)
    .map(str)
    .filter((name): name is string => name !== null && !/^https?:/.test(name));
  const makers = cleanMakers(creators.map((name) => ({ name, role: null })));
  const date = arr(item.year).map(str).find(Boolean) ?? null;
  const years = yearsOf(date);
  const preview = httpsUrl(arr(item.edmPreview).map(str).find(Boolean));
  const display = preview && new URL(preview).hostname === "api.europeana.eu" ? preview : null;
  const open = isCreativeCommons(rights.code);
  const place = arr(obj(item.edmPlaceLabelLangAware).en).map(str).find(Boolean) ?? null;
  return {
    ref: `eu:${id}`,
    source: "europeana",
    sourceName: `${provider} via Europeana`,
    kind: "object",
    tier: "archive",
    access: "free",
    title,
    makers,
    date,
    dateRange: years,
    place,
    techniques: [],
    materials: [],
    creditLine: `${title}${date ? `, ${date}` : ""}. ${provider}, via Europeana. ${rights.label}.`,
    licence: rights,
    designNote: designNoteFor(title, makers, years?.to ?? null),
    image: display
      ? { display, thumb: display, width: null, height: null, hotlinkOnly: !open, saveVia: saveViaFor("europeana", rights.code, true), saveSrc: open ? display : null }
      : null,
    pageUrl,
    snippet: null,
    extra: { type: "object", objectType: null, accession: null, culture: null },
    readable: false,
    ...stamp(now, 7),
  };
}

export const europeanaSource: SourceAdapter = {
  id: "europeana",
  label: "Europeana",
  keys: ["EUROPEANA_API_KEY"],
  wants: (_plan, scope) => scope === "all" || scope === "objects" || scope === "images",
  async search(ctx) {
    const key = ctx.env.EUROPEANA_API_KEY?.trim();
    if (!key) return [];
    const words = queryFor(ctx.plan, "museums");
    const years = ctx.plan.dateFrom !== null && ctx.plan.dateTo !== null ? ` AND YEAR:[${ctx.plan.dateFrom} TO ${ctx.plan.dateTo}]` : "";
    const url = `https://api.europeana.eu/record/v2/search.json?${query({
      query: `${words}${years}`,
      qf: "TYPE:IMAGE",
      media: "true",
      rows: 8,
      profile: "rich",
    })}`;
    const data = obj(await apiJson({ source: "europeana", url, headers: { "x-api-key": key }, signal: ctx.signal, cacheDays: 7 }, ctx.http));
    return arr(data.items)
      .map((item) => europeanaCard(obj(item), ctx.now))
      .filter((draft): draft is ResourceDraft => draft !== null)
      .map((draft): Found => ({ draft }));
  },
};

// ---------------------------------------------------------------------------------------
// Openverse: CC photographs (mostly Flickr) with a ready attribution sentence.

export function openverseCard(item: Record<string, unknown>, now: number): ResourceDraft | null {
  const id = str(item.id);
  const title = str(item.title) ?? "Untitled photograph";
  const pageUrl = httpsUrl(str(item.foreign_landing_url));
  const thumb = httpsUrl(str(item.thumbnail));
  if (!id || !pageUrl || !thumb) return null;
  const version = str(item.license_version);
  const short = `cc ${str(item.license) ?? ""}${version ? ` ${version}` : ""}`.trim();
  const rights = licenceFromShortName(short, str(item.license_url));
  if (!isCreativeCommons(rights.code)) return null;
  const creator = str(item.creator);
  const attribution = str(item.attribution) ? plain(str(item.attribution)!) : imageAttribution(creator, rights.label, "Openverse");
  return {
    ref: `ov:${id}`,
    source: "openverse",
    sourceName: str(item.source) ? `${str(item.source)} via Openverse` : "Openverse",
    kind: "image",
    tier: "community",
    access: "free",
    title,
    makers: cleanMakers([{ name: creator, role: "photographed" }]),
    date: null,
    dateRange: null,
    place: null,
    techniques: [],
    materials: [],
    creditLine: attribution,
    licence: rights,
    designNote: designNoteFor(title, [], null),
    image: { display: thumb, thumb, width: num(item.width), height: num(item.height), hotlinkOnly: false, saveVia: saveViaFor("openverse", rights.code, true), saveSrc: thumb },
    pageUrl,
    snippet: null,
    extra: { type: "image", attribution },
    readable: false,
    ...stamp(now, 7),
  };
}

let openverseToken: { value: string; until: number } | null = null;

async function openverseBearer(ctx: Parameters<SourceAdapter["search"]>[0]): Promise<string | null> {
  const id = ctx.env.OPENVERSE_CLIENT_ID?.trim();
  const secret = ctx.env.OPENVERSE_CLIENT_SECRET?.trim();
  if (!id || !secret) return null;
  if (openverseToken && openverseToken.until > ctx.now + 60_000) return openverseToken.value;
  const response = await ctx.http.fetch("https://api.openverse.org/v1/auth_tokens/token/", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": `Notch/0.1 (research; ${ctx.http.contact})` },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: id, client_secret: secret }).toString(),
    signal: ctx.signal,
  });
  if (!response.ok) return null;
  const data = obj(await response.json());
  const token = str(data.access_token);
  if (!token) return null;
  openverseToken = { value: token, until: ctx.now + (num(data.expires_in) ?? 3600) * 1000 };
  return token;
}

export const openverseSource: SourceAdapter = {
  id: "openverse",
  label: "Openverse",
  keys: ["OPENVERSE_CLIENT_ID", "OPENVERSE_CLIENT_SECRET"],
  wants: (_plan, scope) => scope === "images" || scope === "all",
  async search(ctx) {
    const token = await openverseBearer(ctx);
    if (!token) return [];
    const url = `https://api.openverse.org/v1/images/?${query({ q: queryFor(ctx.plan, "images"), page_size: 8 })}`;
    const data = obj(
      await apiJson({ source: "openverse", url, headers: { authorization: `Bearer ${token}` }, signal: ctx.signal, cacheDays: 7, budget: "openverse" }, ctx.http),
    );
    return arr(data.results)
      .map((item) => openverseCard(obj(item), ctx.now))
      .filter((draft): draft is ResourceDraft => draft !== null)
      .map((draft): Found => ({ draft }));
  },
};

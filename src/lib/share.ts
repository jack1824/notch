import {
  IMAGE_TOO_LARGE,
  IMAGE_TYPE_REFUSED,
  LINK_IN_TEXT as LINK,
  LINK_PROBLEM_TEXT,
  linkInText,
  MAX_TEXT,
  SAVE_FAILED,
  type LinkProblem,
} from "./saving";
import type { ItemSource } from "./types";

// Reading a share (docs/SCREENS.md §11): what Android's share sheet posts to Notch
// (src/lib/pwa.ts, SHARE_ACTION), and the address the share page opens on afterwards. Pure,
// so the route that saves a share (src/app/share-target/receive/route.ts) and the page that
// shows it (src/app/share-target/page.tsx) read the same rules, and the tests check them.
//
// Android never sends `url`: a shared link arrives in `text` (Pinterest's pin.it link,
// Instagram's post link), sometimes with words around it, and Chrome puts the page title in
// `title`. Pictures arrive as files.

/** The most pictures one share saves; more are counted as refused. */
export const MAX_SHARE_FILES = 10;

export interface ShareFields {
  title: string | null;
  text: string | null;
  url: string | null;
}

export interface ParsedShare {
  /** The first http(s) address in url, then text, then title; null when there is none. */
  link: string | null;
  /** The shared title, unless it is just the link; at most MAX_TEXT.title characters. */
  title: string | null;
  /** What else was written, kept as the item's note: the text without the link (or a plain text share). */
  note: string | null;
  /**
   * Where it came from, for the item: a Pinterest link "pinterest", an Instagram link
   * "instagram", another link "web", pictures with no link "share_sheet".
   */
  source: ItemSource;
}

/** What sharing apps add around a link, which is not the student's note. */
const BOILERPLATE = /^(check (out )?this( pin| post| out)?|look at this|shared (via|from) [\w .]+|see this( pin| post)?)[\s.!:,-]*$/i;

function clean(value: string | null | undefined): string | null {
  const text = value?.trim();
  return text ? text : null;
}

/**
 * The first http(s) address in these values, in order, as a full URL; null when none holds
 * one. The sentence's punctuation after it is not part of it (linkInText, the rule a pasted
 * link follows too); a bracket the address opened is.
 */
export function firstLink(...values: (string | null | undefined)[]): string | null {
  for (const value of values) {
    const candidate = value ? linkInText(value) : null;
    if (!candidate) continue;
    try {
      const url = new URL(candidate);
      if ((url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".") && candidate.length <= MAX_TEXT.link) {
        return url.href;
      }
    } catch {
      // Not an address after all: look in the next value.
    }
  }
  return null;
}

/** Where a link is from: Pinterest (pinterest.* or pin.it), Instagram, or another site. */
export function linkSource(link: string): "pinterest" | "instagram" | "web" {
  const host = new URL(link).hostname.toLowerCase();
  if (host === "pin.it" || /(^|\.)pinterest\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(host)) return "pinterest";
  if (/(^|\.)instagram\.com$/.test(host) || host === "instagr.am") return "instagram";
  return "web";
}

/** Reads what was shared: the link to save, the note, the title and the source. */
export function readShare(fields: ShareFields, hasFiles: boolean): ParsedShare {
  const title = clean(fields.title);
  const text = clean(fields.text);
  const link = firstLink(fields.url, text, title);

  let note = text;
  if (note && link) {
    const found = LINK.exec(note)?.[0];
    note = clean(found ? note.replace(found, " ").replace(/\s+/g, " ") : note);
  }
  if (note && BOILERPLATE.test(note)) note = null;
  const titleIsLink = title !== null && link !== null && firstLink(title) === link && title.replace(LINK, "").trim() === "";
  const keptTitle = title && !titleIsLink ? title.replace(/\s+/g, " ").slice(0, MAX_TEXT.title).trim() : null;
  // A plain text share (no link, no picture): the title is the note when there is no text.
  if (!note && !link && !hasFiles) note = keptTitle;

  return {
    link,
    title: keptTitle,
    note: note ? note.slice(0, MAX_TEXT.note).trim() : null,
    source: link ? linkSource(link) : "share_sheet",
  };
}

// ---------------------------------------------------------------------------------------
// The share page's address
// ---------------------------------------------------------------------------------------

/** Why nothing was saved: the share page's ?error=. */
export type ShareError = "nothing" | "type" | "size" | "failed";

export const SHARE_ERROR_TEXT: Readonly<Record<ShareError, string>> = {
  nothing: "Nothing came through to save. Share the picture or link again.",
  type: IMAGE_TYPE_REFUSED,
  size: IMAGE_TOO_LARGE,
  failed: SAVE_FAILED,
};

/** The share error for a save's error sentence (storeImageItem's): its type, its size, or a failed save. */
export function shareErrorFor(error: string | null): ShareError {
  if (error === IMAGE_TYPE_REFUSED) return "type";
  if (error === IMAGE_TOO_LARGE) return "size";
  return "failed";
}

/**
 * What the share page shows: the items saved, how many pictures were refused (and how many of
 * those went past MAX_SHARE_FILES), why a link came without its picture, or why nothing was
 * saved.
 */
export interface ShareOutcome {
  items: string[];
  refused: number;
  /** Of the refused pictures, those past the most one share saves; never more than refused. */
  capped: number;
  /** Why a saved link has no picture (LINK_PROBLEM_TEXT); null when it has one, or no link was saved. */
  notice: LinkProblem | null;
  error: ShareError | null;
}

const ITEM_ID = /^[A-Za-z0-9-]{1,64}$/;
const ERRORS: readonly ShareError[] = ["nothing", "type", "size", "failed"];
const MAX_COUNT = 99;

const isNotice = (value: string | undefined): value is LinkProblem => value !== undefined && Object.hasOwn(LINK_PROBLEM_TEXT, value);

/**
 * The share page's address for an outcome: /share-target?item=<id>&item=<id>&refused=2&capped=1
 * &notice=no_image, or /share-target?error=type when nothing was saved. Relative, so a
 * forwarded host or a tunnel never ends up in it.
 */
export function shareLocation({ items, refused, capped, notice, error }: ShareOutcome): string {
  const query = new URLSearchParams();
  const ids = items.filter((id) => ITEM_ID.test(id)).slice(0, MAX_SHARE_FILES);
  if (ids.length === 0) query.set("error", error ?? "nothing");
  for (const id of ids) query.append("item", id);
  if (ids.length > 0) {
    const refusedCount = Math.min(Math.max(0, Math.floor(refused)), MAX_COUNT);
    if (refusedCount > 0) query.set("refused", String(refusedCount));
    const cappedCount = Math.min(Math.max(0, Math.floor(capped)), refusedCount);
    if (cappedCount > 0) query.set("capped", String(cappedCount));
    if (notice && isNotice(notice)) query.set("notice", notice);
  }
  return `/share-target?${query}`;
}

/** Reads the share page's search params (Next's searchParams) back into an outcome; malformed values are dropped. */
export function readShareQuery(params: Readonly<Record<string, string | string[] | undefined>>): ShareOutcome {
  const all = (name: string) => [params[name] ?? []].flat();
  const items = [...new Set(all("item").filter((id) => ITEM_ID.test(id)))].slice(0, MAX_SHARE_FILES);
  const count = (name: string) => {
    const value = Number(all(name)[0]);
    return Number.isInteger(value) && value > 0 ? Math.min(value, MAX_COUNT) : 0;
  };
  const refused = count("refused");
  const error = all("error")[0];
  const notice = all("notice")[0];
  return {
    items,
    refused,
    capped: Math.min(count("capped"), refused),
    notice: items.length > 0 && isNotice(notice) ? notice : null,
    error: ERRORS.includes(error as ShareError) ? (error as ShareError) : null,
  };
}

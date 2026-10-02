import { SHARE_FILE_FIELD, SHARE_TEXT_FIELDS } from "@/lib/pwa";
import { LINK_PROBLEM_TEXT, MAX_TEXT, type LinkProblem } from "@/lib/saving";
import { MAX_SHARE_FILES, readShare, shareErrorFor, shareLocation, type ShareError } from "@/lib/share";
import { MAX_IMAGE_BYTES } from "@/lib/files";
import { cleanPageUrl } from "@/lib/link-preview";
import { storeImageItem, storeLinkItem, storeNoteItem } from "@/lib/store/student";
import type { ItemSource } from "@/lib/types";

// Where Android's share sheet posts what a student shares to Notch (src/lib/pwa.ts,
// SHARE_ACTION; docs/SCREENS.md §11). No service worker: Chrome sends the share as a plain
// multipart POST from the installed app, with the persona cookie, and opens whatever this
// answers. Everything is saved here, before the share page opens, so leaving that page never
// loses a share: each picture through storeImageItem, a link (its picture fetched,
// src/lib/link-preview.ts) through storeLinkItem, plain text as a note. Each save refreshes
// the pages itself. Then a 303 to the share page with the saved ids, or why nothing was
// saved (shareLocation in src/lib/share.ts).
//
// Route handlers get none of the origin checks server actions have, and until M4 there is no
// sign-in, so a post from another site is refused (fromAnotherSite). Chrome marks a share
// "same-origin" (the app starts it), older versions "none"; curl sends none at all.

/** Text in a shared text field is short; a text file arrives in its place now and then. */
const MAX_TEXT_FILE_BYTES = 64 * 1024;
/** The largest share read at all: every picture at its limit, plus the text fields. */
const MAX_SHARE_BYTES = MAX_SHARE_FILES * MAX_IMAGE_BYTES + 1024 * 1024;

/** Post, redirect, get: the share page opens as a plain GET and a reload never posts again. */
function see(location: string): Response {
  // Relative, so a forwarded host or a tunnel never ends up in it.
  return new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });
}

function refuse(): Response {
  return new Response("Notch takes shares from its own app only.", {
    status: 403,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/** A text field's value; a small text file sent in its place (Chrome does, for a shared .txt) is read too. */
async function textOf(form: FormData, name: string): Promise<string | null> {
  const value = form.get(name);
  if (typeof value === "string") return value.trim() ? value : null;
  if (value instanceof File && value.size > 0 && value.size <= MAX_TEXT_FILE_BYTES && /^text\/plain\b|^$/.test(value.type)) {
    const text = await value.text().catch(() => "");
    return text.trim() ? text : null;
  }
  return null;
}

/** The host the post came to, read as Next reads it for server actions: x-forwarded-host, then host. */
function hostsOf(request: Request): string[] {
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = request.headers.get("host") ?? new URL(request.url).host;
  return forwarded ? [forwarded, host] : [host];
}

/**
 * A post another site's page made. A browser with Fetch Metadata says so in Sec-Fetch-Site
 * (every Chrome that can share files to an app does). One without it (Safari before 16.4,
 * Firefox before 90) still sends Origin with a form post: refused unless it is this server,
 * "null" included (a sandboxed frame sends that). curl sends neither, and is let through.
 */
function fromAnotherSite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "cross-site" || site === "same-site";
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return !hostsOf(request).includes(new URL(origin).host);
  } catch {
    return true;
  }
}

/** The site a shared page is on, for a picture shared with its link: "vogue.com". */
function siteLabel(link: string | null, source: ItemSource): string | null {
  if (!link || source !== "web") return null;
  return new URL(link).hostname.replace(/^www\./, "");
}

/** The LinkProblem behind a saved link's notice sentence, for the share page to say it again. */
function noticeCode(notice: string | null): LinkProblem | null {
  if (!notice) return null;
  return (Object.keys(LINK_PROBLEM_TEXT) as LinkProblem[]).find((problem) => LINK_PROBLEM_TEXT[problem] === notice) ?? null;
}

export async function POST(request: Request): Promise<Response> {
  if (fromAnotherSite(request)) return refuse();

  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_SHARE_BYTES) return see(shareLocation({ items: [], refused: 0, error: "size" }));

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return see(shareLocation({ items: [], refused: 0, error: "failed" }));
  }

  const fields = {
    title: await textOf(form, SHARE_TEXT_FIELDS.title),
    text: await textOf(form, SHARE_TEXT_FIELDS.text),
    url: await textOf(form, SHARE_TEXT_FIELDS.url),
  };
  const files = form.getAll(SHARE_FILE_FIELD).filter((value): value is File => value instanceof File && value.size > 0);
  const share = readShare(fields, files.length > 0);
  // The shared page's address as a link capture keeps it (storeLinkItem): no igsh, utm_* or fragment.
  const pageUrl = share.link ? cleanPageUrl(new URL(share.link)) : null;

  const items: string[] = [];
  /** Pictures past the most one share saves, so the page can say why they were left. */
  const capped = Math.max(0, files.length - MAX_SHARE_FILES);
  let refused = capped;
  let firstError: string | null = null;
  let notice: LinkProblem | null = null;

  for (const file of files.slice(0, MAX_SHARE_FILES)) {
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      // The upload broke off: counted as refused, and reads as a failed save.
      refused++;
      continue;
    }
    const saved = await storeImageItem({
      bytes,
      source: share.source,
      sourceLabel: siteLabel(pageUrl, share.source),
      url: pageUrl,
      title: share.title,
      note: share.note,
      // The cutting table's first-placement grid places each one.
      canvas: null,
    });
    if (saved.ok) items.push(saved.value.id);
    else {
      refused++;
      firstError ??= saved.error;
    }
  }

  // The link on its own when it came without pictures, or when none of them could be kept (a
  // HEIC photo shared with its page): the link is still what the student meant to keep.
  if (items.length === 0 && share.link) {
    const saved = await storeLinkItem({ url: share.link, title: share.title, note: share.note, canvas: null });
    if (saved.ok) {
      items.push(saved.value.item.id);
      notice = noticeCode(saved.value.notice);
    } else {
      // An address Notch must not open (a private network, a malformed one): keep what was
      // shared as a note, so the share is never lost.
      const text = (fields.text ?? fields.url ?? fields.title ?? "").trim().slice(0, MAX_TEXT.note);
      const kept = text ? await storeNoteItem({ note: text, source: "share_sheet", canvas: null }) : null;
      if (kept?.ok) items.push(kept.value.id);
      else firstError ??= saved.error;
    }
  } else if (files.length === 0 && share.note) {
    const saved = await storeNoteItem({ note: share.note, source: "share_sheet", canvas: null });
    if (saved.ok) items.push(saved.value.id);
    else firstError ??= saved.error;
  }

  let error: ShareError | null = null;
  if (items.length === 0) {
    error = files.length === 0 && !share.link && !share.note ? "nothing" : shareErrorFor(firstError);
  }
  // What the share page says beside the items: why a link came without its picture, and how
  // many pictures went past the limit (the rest of refused were the wrong type or size).
  const extra = new URLSearchParams();
  if (items.length > 0 && notice) extra.set("notice", notice);
  if (items.length > 0 && capped > 0) extra.set("capped", String(capped));
  const location = shareLocation({ items, refused, error });
  return see(extra.toString() ? `${location}&${extra}` : location);
}

/** Opened as an address (a bookmark, a reload of an old share): the share page explains. */
export function GET(): Response {
  return see("/share-target");
}

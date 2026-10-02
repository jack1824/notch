import type { ActionResult } from "@/app/studio/actions";
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from "./files";

// What every Studio save shares (L0): the sentence for a change that did not save, the image
// checks the browser makes before an upload, the sentences for a saved link whose picture
// could not be fetched, and settle() for a request that never arrived. The server actions
// (src/app/studio/actions.ts) use the same words, so one failure always reads the same way
// wherever it shows.

export const SAVE_FAILED = "That did not save. Try again.";
export const IMAGE_TYPE_REFUSED = "Save a JPEG, PNG, WebP, GIF or AVIF image.";
export const IMAGE_TOO_LARGE = "That image is over 15 MB. Save a smaller one.";

/**
 * The longest text each field keeps: the actions refuse more, so the fields stop there.
 * `title` is an item's title, `alt` its description of the picture (alt_text).
 */
export const MAX_TEXT = { brief: 20000, note: 2000, link: 2000, title: 200, alt: 300 } as const;

/**
 * Why a link's picture could not be saved (src/lib/link-preview.ts). The first two refuse
 * the link (nothing is saved); every other one is a notice for a link saved without its
 * picture, which the student can add (attachImage).
 */
export type LinkProblem =
  | "invalid_url"
  | "blocked_address"
  | "unreachable"
  | "timeout"
  | "refused"
  | "not_found"
  | "no_image"
  | "image_too_large"
  | "image_type"
  | "pinterest_board"
  | "instagram_hidden";

export const LINK_PROBLEM_TEXT: Readonly<Record<LinkProblem, string>> = {
  invalid_url: "That does not look like a link. Paste the full address.",
  blocked_address: "Notch cannot open that address. Paste a link to a public page.",
  unreachable: "Notch could not reach that site. Add the picture yourself to keep it.",
  timeout: "That site took too long to answer. Add the picture yourself to keep it.",
  refused: "That site does not let Notch fetch its pictures. Add a screenshot to keep it.",
  not_found: "That page was not found. Check the link, or add the picture yourself.",
  no_image: "That page has no picture Notch can save. Add one yourself to keep it.",
  image_too_large: "That picture is over 15 MB. Add a smaller copy to keep it.",
  image_type: "That picture is not a JPEG, PNG, WebP, GIF or AVIF. Add a copy to keep it.",
  pinterest_board: "That is a Pinterest board or profile. Share a single pin to save its picture.",
  instagram_hidden: "Instagram did not share that picture. The post may be private. Add a screenshot to keep it.",
};

/** An http(s) address in running text, up to the first space, angle bracket, quote or guillemet. */
export const LINK_IN_TEXT = /https?:\/\/[^\s<>"'«»]+/i;
/** Punctuation that ends the sentence around a link rather than the link itself. */
const SENTENCE_END = /[.,;:!?'"’”]/;
const CLOSING: Readonly<Record<string, string>> = { ")": "(", "]": "[", "}": "{" };

const count = (text: string, char: string) => text.split(char).length - 1;

/**
 * A link without the sentence's punctuation after it: "https://example.com/page," and
 * "(https://vogue.com)" lose the comma and the bracket, but a bracket the address opened
 * stays (https://en.wikipedia.org/wiki/Ajrakh_(textile)). The one rule for a pasted link
 * (link-preview.ts, parseLinkInput) and a shared one (share.ts, firstLink).
 */
export function trimLink(candidate: string): string {
  let link = candidate;
  for (;;) {
    const last = link.at(-1) ?? "";
    const opening = CLOSING[last];
    if (SENTENCE_END.test(last) || (opening && count(link, last) > count(link, opening))) link = link.slice(0, -1);
    else return link;
  }
}

/** The first http(s) address in text ("Look at this https://pin.it/abc!"), trimmed (trimLink); null when there is none. */
export function linkInText(text: string): string | null {
  const found = LINK_IN_TEXT.exec(text)?.[0];
  return found ? trimLink(found) || null : null;
}

/** Why uploadImage would refuse this file, checked before sending it; null when it would take it. */
export function imageProblem(file: Pick<File, "type" | "size">): string | null {
  if (!IMAGE_TYPES[file.type]) return IMAGE_TYPE_REFUSED;
  if (file.size > MAX_IMAGE_BYTES) return IMAGE_TOO_LARGE;
  return null;
}

/**
 * A server action's answer, with a request that never arrived (no connection, the server
 * gone, a body over its limit) turned into a failed result, so every caller has one path to
 * a toast.
 */
export async function settle<T>(action: Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await action;
  } catch {
    return { ok: false, error: SAVE_FAILED };
  }
}

import { mayRead } from "./relevance";
import type { Resource } from "./types";

// Stage 4 of a run (the research judge report §3): read a few pages for passages. At most 6
// pages, 4 at a time, 6 s a page and 10 s in all, only cards marked readable (web results and
// V&A records, whose server-rendered page carries the object's description) and never a
// do-not-read host (Sahapedia's terms ban scraping, Global InCH's ban storage, D'source had
// injected spam). The reader itself is injected: the server's goes through link-preview's
// SSRF-safe safeGet and keeps only the visible text (./server.ts); tests pass a fake.

export const MAX_PAGES = 6;
/** Web pages beyond those read for passages, read only to see whether they sell (judge §2). */
export const MAX_CHECK_PAGES = 8;
const CONCURRENT = 4;
export const PAGE_MS = 6_000;
export const READ_MS = 10_000;

/** Reads one page's visible text, or null when it cannot (blocked, not HTML, too slow). */
export type PageReader = (url: string, signal: AbortSignal) => Promise<string | null>;

export interface ReadProgress {
  done: number;
  total: number;
  title: string | null;
  publisher: string | null;
}

/** The cards to read, in rank order: readable, not do-not-read, at most MAX_PAGES. */
export function pagesToRead(resources: readonly Resource[]): Resource[] {
  return resources.filter((resource) => resource.readable && mayRead(resource.pageUrl)).slice(0, MAX_PAGES);
}

/**
 * The other web pages, read only for the shop check: a retailer's blog post ranked below the
 * pages read for passages would otherwise stay on the grid unchecked. Their text never becomes
 * a passage.
 */
export function pagesToCheck(resources: readonly Resource[]): Resource[] {
  const read = new Set(pagesToRead(resources));
  return resources.filter((resource) => resource.source === "web" && resource.readable && mayRead(resource.pageUrl) && !read.has(resource)).slice(0, MAX_CHECK_PAGES);
}

/**
 * Reads the pages, a few at a time, and returns each page's text by card reference. A page that
 * fails or runs out of time is left out; the run goes on with what was read.
 */
export async function readPages(
  resources: readonly Resource[],
  reader: PageReader,
  signal: AbortSignal,
  onProgress: (progress: ReadProgress) => void = () => {},
  pick: (resources: readonly Resource[]) => Resource[] = pagesToRead,
): Promise<Map<string, string>> {
  const pages = pick(resources);
  const texts = new Map<string, string>();
  if (pages.length === 0) return texts;
  const all = AbortSignal.any([signal, AbortSignal.timeout(READ_MS)]);
  let next = 0;
  let done = 0;
  onProgress({ done, total: pages.length, title: pages[0]?.title ?? null, publisher: pages[0]?.sourceName ?? null });
  const worker = async () => {
    while (next < pages.length && !all.aborted) {
      const page = pages[next++];
      try {
        const text = await reader(page.pageUrl, AbortSignal.any([all, AbortSignal.timeout(PAGE_MS)]));
        if (text && text.trim().length >= 80) texts.set(page.ref, text);
      } catch {
        // A page that cannot be read is left out.
      }
      done += 1;
      onProgress({ done, total: pages.length, title: page.title, publisher: page.sourceName });
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENT, pages.length) }, worker));
  return texts;
}

import { hasPhrase, spellingsOf } from "../aliases";
import { clipText, plain } from "../credit";
import { apiJson, query } from "../http";
import { licence } from "../licence";
import type { ResourceDraft } from "../types";
import { arr, num, obj, str } from "./shared";
import { queryFor, stamp, type Found, type SourceAdapter } from "./types";

// English Wikipedia (no key; a User-Agent with a contact gives 200 requests a minute): the
// encyclopedia tier, for orientation. Weak on craft facts (the scholarly report found the
// Kalamkari article's references are mostly blogs), so it ranks below museums and the craft
// list, and its card is labelled Encyclopedia. The top article's plain-text extract (CC BY-SA)
// is sent as a passage; its thumbnail is not shown, because a Commons picture has its own
// licence, not the article's.

const EXTRACT_CHARS = 5_000;

/** Pages that are not articles about the topic: disambiguation and name pages, films, albums, songs. */
const NOT_ARTICLES = /\((disambiguation|surname|given name|name|film|album|song|soundtrack|band|novel|tv series|video game)\)/i;

export function wikipediaCard(page: { key: string; title: string; description: string | null; excerpt: string | null }, now: number): ResourceDraft {
  const pageUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(page.key)}`;
  return {
    ref: `wikipedia:${page.key}`,
    source: "wikipedia",
    sourceName: "Wikipedia",
    kind: "text",
    tier: "encyclopedia",
    access: "free",
    title: page.title,
    makers: [],
    date: null,
    dateRange: null,
    place: null,
    techniques: [],
    materials: [],
    creditLine: `"${page.title}", Wikipedia, CC BY-SA 4.0.`,
    licence: licence("CC-BY-SA", { version: "4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/", label: "Text CC BY-SA 4.0, credit and share alike" }),
    designNote: null,
    image: null,
    pageUrl,
    snippet: clipText([page.description, page.excerpt].filter(Boolean).join(". "), 300),
    extra: { type: "text", site: "en.wikipedia.org", foundVia: null },
    readable: false,
    ...stamp(now, 7),
  };
}

export const wikipediaSource: SourceAdapter = {
  id: "wikipedia",
  label: "Wikipedia",
  wants: (_plan, scope) => scope === "all" || scope === "read",
  async search(ctx) {
    const q = queryFor(ctx.plan, "encyclopedia");
    const data = obj(
      await apiJson(
        { source: "wikipedia", url: `https://en.wikipedia.org/w/rest.php/v1/search/page?${query({ q, limit: 4 })}`, signal: ctx.signal, cacheDays: 7 },
        ctx.http,
      ),
    );
    const terms = ctx.plan.mustTerms.flatMap(spellingsOf);
    const pages = arr(data.pages)
      .map((page) => {
        const record = obj(page);
        return {
          key: str(record.key) ?? "",
          title: str(record.title) ?? "",
          description: str(record.description),
          excerpt: str(record.excerpt) ? plain(str(record.excerpt)!) : null,
        };
      })
      // An article counts only when a must-term is in its title or description ("Kandangi"
      // brings a film soundtrack second), and never a disambiguation or name page.
      .filter((page) => page.key && page.title && !NOT_ARTICLES.test(page.title) && !/disambiguation|surname|given name/i.test(page.description ?? ""))
      .filter((page) => terms.some((term) => hasPhrase(`${page.title} ${page.description ?? ""}`, term)))
      .slice(0, 2);
    if (pages.length === 0) return [];

    // The top article's text, as plain text.
    const top = pages[0];
    let text: string | null = null;
    try {
      const extract = obj(
        await apiJson(
          {
            source: "wikipedia",
            url: `https://en.wikipedia.org/w/api.php?${query({
              action: "query",
              format: "json",
              formatversion: 2,
              redirects: 1,
              prop: "extracts",
              explaintext: 1,
              exsectionformat: "plain",
              exchars: EXTRACT_CHARS,
              titles: top.key,
            })}`,
            signal: ctx.signal,
            cacheDays: 7,
          },
          ctx.http,
        ),
      );
      const page = obj(arr(obj(extract.query).pages)[0]);
      text = str(page.extract);
      if (num(page.missing) !== null || page.missing === true) text = null;
    } catch {
      text = null;
    }
    return pages.map(
      (page, index): Found => ({
        draft: wikipediaCard(page, ctx.now),
        passage: index === 0 && text ? { text, kind: "encyclopedia", licence: "CC BY-SA 4.0", page: null } : undefined,
      }),
    );
  },
};

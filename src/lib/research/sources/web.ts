import { clipText, httpsUrl, siteOf } from "../credit";
import { apiJson } from "../http";
import { licence } from "../licence";
import { COPY_DOMAINS, DO_NOT_READ_HOSTS, mayRead, SHOP_DOMAINS } from "../relevance";
import type { ResourceDraft } from "../types";
import { arr, obj, str } from "./shared";
import { queryFor, stamp, type Found, type SourceAdapter } from "./types";

// Web search through Tavily (the research judge report §2: Exa's terms forbid display without
// written permission, Tavily's do not). TAVILY_API_KEY in env; the user's budget (2026-10-03):
// basic search only (1 credit), at most 30 searches a day across the app, cached 7 days. Only the
// planner's design words (8 at most) are sent, never the student's own text, and Tavily's own AI
// answer, images and raw content are never asked for. Results are web pages: labelled "found on
// <site>", read for passages through the SSRF-safe page reader unless the host is do-not-read,
// and saved through the page's own preview. Shop pages are excluded and filtered again in code.

export const WEB_CACHE_DAYS = 7;

export function webCard(result: Record<string, unknown>, now: number): ResourceDraft | null {
  const pageUrl = httpsUrl(str(result.url));
  const title = str(result.title);
  if (!pageUrl || !title) return null;
  const site = siteOf(pageUrl);
  return {
    ref: `web:${pageUrl.replace(/\/$/, "")}`,
    source: "web",
    sourceName: site,
    kind: "text",
    tier: "web",
    access: "free",
    title: clipText(title, 200)!,
    makers: [],
    date: str(result.published_date)?.slice(0, 10) ?? null,
    dateRange: null,
    place: null,
    techniques: [],
    materials: [],
    creditLine: `${clipText(title, 200)}. ${site}.`,
    licence: licence("unknown", { label: "Web page, check the site's terms" }),
    designNote: null,
    image: null,
    pageUrl,
    snippet: clipText(str(result.content), 300),
    extra: { type: "text", site, foundVia: "web search" },
    readable: mayRead(pageUrl),
    ...stamp(now, WEB_CACHE_DAYS),
  };
}

export const webSource: SourceAdapter = {
  id: "web",
  label: "Web search",
  keys: ["TAVILY_API_KEY"],
  wants: (plan, scope) => (scope === "all" || scope === "read") && plan.queries.web !== null,
  async search(ctx) {
    const key = ctx.env.TAVILY_API_KEY?.trim();
    if (!key) return [];
    const words = queryFor(ctx.plan, "web").split(/\s+/).slice(0, 8).join(" ");
    const data = obj(
      await apiJson(
        {
          source: "web",
          url: "https://api.tavily.com/search",
          method: "POST",
          headers: { authorization: `Bearer ${key}` },
          body: {
            query: words,
            search_depth: "basic",
            max_results: 8,
            include_answer: false,
            include_images: false,
            include_raw_content: false,
            exclude_domains: [...SHOP_DOMAINS, ...COPY_DOMAINS, ...DO_NOT_READ_HOSTS.filter((host) => !["sahapedia.org", "dsource.in"].includes(host))],
          },
          signal: ctx.signal,
          cacheDays: WEB_CACHE_DAYS,
          budget: "tavily",
        },
        ctx.http,
      ),
    );
    return arr(data.results)
      .map((result) => webCard(obj(result), ctx.now))
      .filter((draft): draft is ResourceDraft => draft !== null)
      .map((draft): Found => ({ draft }));
  },
};

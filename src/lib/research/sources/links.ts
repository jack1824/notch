import { hasPhrase, KNOWN_PLACES } from "../aliases";
import { licence } from "../licence";
import type { ResearchPlan, ResourceDraft, Scope } from "../types";
import { curatedRowsFor } from "./curated";
import { stamp, type Found, type SourceAdapter } from "./types";

// "Look further": search links into archives that have no API, or whose terms bar fetching
// (the archives report §5; judge §1.1). They are never fetched by Notch: the card opens the
// archive's own search with the plan's words. At most three, chosen by the question: Indian
// craft archives for a craft, Google Arts & Culture for objects and images, YouTube when a
// video search is wanted but the YouTube key is not set. Only addresses checked by the research
// are used.

interface LinkOut {
  id: string;
  archive: string;
  holds: string;
  href: (q: string) => string;
}

const LINK_OUTS: Readonly<Record<string, LinkOut>> = {
  sahapedia: {
    id: "sahapedia",
    archive: "Sahapedia",
    holds: "Essays and interviews on Indian arts, crafts and artisans",
    href: (q) => `https://www.sahapedia.org/search/node?keys=${encodeURIComponent(q)}`,
  },
  indianculture: {
    id: "indianculture",
    archive: "Indian Culture",
    holds: "The Ministry of Culture's portal, including Textiles and Fabrics of India",
    href: (q) => `https://www.indianculture.gov.in/search?search_api_fulltext=${encodeURIComponent(q)}`,
  },
  artsandculture: {
    id: "artsandculture",
    archive: "Google Arts & Culture",
    holds: "Museum collections and stories, with many Indian textile holdings",
    href: (q) => `https://artsandculture.google.com/search?q=${encodeURIComponent(q)}`,
  },
  ignca: {
    id: "ignca",
    archive: "IGNCA",
    holds: "The Indira Gandhi National Centre for the Arts: archives and programmes",
    href: (q) => `https://ignca.gov.in/?s=${encodeURIComponent(q)}`,
  },
  youtube: {
    id: "youtube",
    archive: "YouTube",
    holds: "Process videos. Check who made each one before you rely on it",
    href: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
  },
};

/** Whether the question is about an Indian craft or place. */
function isIndian(plan: ResearchPlan, question: string, curatedMatched: boolean): boolean {
  if (curatedMatched) return true;
  return KNOWN_PLACES.some((place) => place.india && hasPhrase(`${question} ${plan.place ?? ""}`, place.name));
}

/** The link-outs for a plan, at most three, in order. */
export function linkOutsFor(plan: ResearchPlan, scope: Scope, question: string, curatedMatched: boolean, youtubeOff: boolean): LinkOut[] {
  const chosen: LinkOut[] = [];
  const add = (id: keyof typeof LINK_OUTS) => {
    if (chosen.length < 3 && !chosen.includes(LINK_OUTS[id])) chosen.push(LINK_OUTS[id]);
  };
  if (scope === "watch" || (youtubeOff && plan.intent.includes("technique") && plan.queries.video)) add("youtube");
  const indian = isIndian(plan, question, curatedMatched);
  if (indian && plan.intent.some((intent) => intent === "craft" || intent === "history" || intent === "place")) {
    add("sahapedia");
    add("indianculture");
  }
  if (scope !== "read") add("artsandculture");
  if (indian) add("ignca");
  return chosen;
}

export function linkCard(link: LinkOut, q: string, now: number): ResourceDraft {
  return {
    ref: `link:${link.id}:${q.toLowerCase()}`,
    source: "links",
    sourceName: link.archive,
    kind: "search_link",
    tier: "archive",
    access: "free",
    title: `Search ${link.archive} for "${q}"`,
    makers: [],
    date: null,
    dateRange: null,
    place: null,
    techniques: [],
    materials: [],
    creditLine: link.archive,
    licence: licence("unknown", { label: "Opens the archive's own search" }),
    designNote: null,
    image: null,
    pageUrl: link.href(q),
    snippet: link.holds,
    extra: { type: "search_link", archive: link.archive, holds: link.holds },
    readable: false,
    ...stamp(now, 7),
  };
}

export const linksSource: SourceAdapter = {
  id: "links",
  label: "Look further",
  wants: () => true,
  async search(ctx) {
    const q = (ctx.plan.mustTerms[0] ?? ctx.plan.topic).slice(0, 60);
    const curated = curatedRowsFor(ctx.craftSources, [ctx.question, ...ctx.plan.mustTerms].join(" \n ")).length > 0;
    const youtubeOff = !ctx.env.YOUTUBE_API_KEY?.trim();
    return linkOutsFor(ctx.plan, ctx.scope, ctx.question, curated, youtubeOff).map(
      (link): Found => ({ draft: linkCard(link, q, ctx.now) }),
    );
  },
};

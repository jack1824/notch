import type { EventSource, UUID } from "../types";

// The Front Row insight rules (docs/DATA_MODEL.md, "Insight rules"), pure over facts built from
// a student's real events (src/lib/data/front-row.ts). At most three insights, in priority
// order; when none of the first three fires, the "nothing yet" insight stands alone, so there
// is always something to say and one thing to do. "Visitors", never "Recruiters", until brand
// accounts exist.

export interface InsightFacts {
  /** The student's published projects, in portfolio order (sort_order). */
  published: { id: UUID; title: string; sortOrder: number; hasTechPack: boolean }[];
  /** Project page views in the period, by project id. */
  viewsByProject: Record<UUID, number>;
  /**
   * Time on chapters from project page views: the tech pack chapters together, and each other
   * stage key. A sample is a view that spent at least a second on that chapter.
   */
  chapterTimes: { techPack: { avgMs: number; samples: number }; others: { stage: string; avgMs: number; samples: number }[] };
  /** Landings (visits) by where they came from. */
  visitsBySource: Partial<Record<EventSource, number>>;
}

/** What an insight's button does. */
export type InsightActionView =
  /** Put the project first on the portfolio (moveProjectToFront). */
  | { kind: "move_to_front"; projectId: UUID; label: string; doneTitle: string }
  /** Open a Studio page. */
  | { kind: "link"; href: string; label: string }
  /** Copy the portfolio link, tagged with ?ref= when `ref` is set. */
  | { kind: "copy_link"; ref: EventSource | null; label: string };

export interface InsightView {
  /** Which rule said it: 1 lead project, 2 tech pack, 3 best source, 4 nothing yet. */
  rule: 1 | 2 | 3 | 4;
  text: string;
  action: InsightActionView;
}

/** Where the insight shows: its button says it the way that screen does. */
export type InsightPlace = "front_row" | "today";

const WORDS = ["", "", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

/** "two" to "nine" in words, numerals from 10 (FrontRow.dc.html:35). */
export function timesWord(n: number): string {
  return n >= 2 && n <= 9 ? WORDS[n] : String(n);
}

/** A project's short name in a sentence: the title up to its first comma ("Monsoon, reworked in khadi" is "Monsoon"). */
export function shortTitle(title: string): string {
  return title.split(",")[0].trim() || title.trim();
}

/** How many samples a chapter average needs before it means anything. */
const MIN_SAMPLES = 5;

/** The sources rule 3 compares: the ones a student shares a link on. Direct and search never count. */
const SHARED_SOURCES: readonly EventSource[] = ["instagram", "qr", "linkedin", "other"];

/** "1 visit", "3 visits". */
function visitsCount(n: number): string {
  return n === 1 ? "1 visit" : `${n} visits`;
}

const SOURCE_SENTENCES: Partial<Record<EventSource, (n: number) => string>> = {
  instagram: (n) => `Your Instagram link brought ${visitsCount(n)}.`,
  qr: (n) => `Your QR cards brought ${visitsCount(n)}.`,
  linkedin: (n) => `LinkedIn brought ${visitsCount(n)}.`,
  other: (n) => `Other sites brought ${visitsCount(n)}.`,
};

const COPY_LABELS: Partial<Record<EventSource, string>> = {
  instagram: "Copy your Instagram link",
  qr: "Copy your QR card link",
  linkedin: "Copy your LinkedIn link",
  other: "Copy portfolio link",
};

/** Rule 4, the fallback: shown only when nothing else is. */
export const NOTHING_YET: InsightView = {
  rule: 4,
  text: "Share your portfolio link to start seeing who looks.",
  action: { kind: "copy_link", ref: null, label: "Copy portfolio link" },
};

/**
 * Rule 4 once there are visits but too few for the other rules: what the visits so far came
 * from, and to keep sharing, rather than "start seeing who looks" to a student who already does.
 */
function keepSharing(facts: InsightFacts): InsightView {
  let best: { source: EventSource; visits: number } | null = null;
  for (const source of SHARED_SOURCES) {
    const visits = facts.visitsBySource[source] ?? 0;
    if (visits > (best?.visits ?? 0)) best = { source, visits };
  }
  if (best) {
    return {
      rule: 4,
      text: `${SOURCE_SENTENCES[best.source]!(best.visits)} Keep sharing it to see more of who looks.`,
      action: { kind: "copy_link", ref: best.source === "other" ? null : best.source, label: COPY_LABELS[best.source]! },
    };
  }
  const total = Object.values(facts.visitsBySource).reduce((sum, visits) => sum + (visits ?? 0), 0);
  return {
    rule: 4,
    text: `Your portfolio has had ${visitsCount(total)} so far. Share your link to see more of who looks.`,
    action: NOTHING_YET.action,
  };
}

/** The insights for a period, at most three, in priority order; never empty. */
export function insightsFor(facts: InsightFacts, place: InsightPlace, techPackHref: (projectId: UUID) => string): InsightView[] {
  const insights: InsightView[] = [];

  // 1. A lead project far ahead of the rest, not yet first on the portfolio.
  if (facts.published.length >= 2) {
    const ranked = [...facts.published].sort(
      (a, b) => (facts.viewsByProject[b.id] ?? 0) - (facts.viewsByProject[a.id] ?? 0) || a.sortOrder - b.sortOrder,
    );
    const [a, b] = ranked;
    const viewsA = facts.viewsByProject[a.id] ?? 0;
    const viewsB = facts.viewsByProject[b.id] ?? 0;
    const firstOnPortfolio = [...facts.published].sort((x, y) => x.sortOrder - y.sortOrder)[0];
    if (viewsA >= 5 && viewsA >= 2 * viewsB && firstOnPortfolio.id !== a.id) {
      const name = shortTitle(a.title);
      insights.push({
        rule: 1,
        text:
          viewsB > 0
            ? `${name} gets ${timesWord(Math.floor(viewsA / viewsB))} times more attention than your other work. Put it first.`
            : `${name} gets all the attention so far. Put it first.`,
        action: {
          kind: "move_to_front",
          projectId: a.id,
          label: place === "today" ? "Move it to the top" : "Reorder portfolio",
          doneTitle: `${name} is first on your portfolio`,
        },
      });
    }
  }

  // 2. Visitors stay longest on tech packs, and a published project has none.
  const { techPack, others } = facts.chapterTimes;
  const missing = [...facts.published].sort((x, y) => x.sortOrder - y.sortOrder).find((project) => !project.hasTechPack);
  if (
    missing &&
    techPack.samples >= MIN_SAMPLES &&
    others.filter((other) => other.samples >= MIN_SAMPLES).every((other) => techPack.avgMs >= other.avgMs)
  ) {
    insights.push({
      rule: 2,
      text: "Visitors spend the longest on your tech pack pages.",
      action: { kind: "link", href: techPackHref(missing.id), label: `Add a tech pack to ${shortTitle(missing.title)}` },
    });
  }

  // 3. The shared link that brought the most visits.
  let best: { source: EventSource; visits: number } | null = null;
  for (const source of SHARED_SOURCES) {
    const visits = facts.visitsBySource[source] ?? 0;
    if (visits > (best?.visits ?? 0)) best = { source, visits };
  }
  if (best && best.visits >= 3) {
    insights.push({
      rule: 3,
      text: SOURCE_SENTENCES[best.source]!(best.visits),
      action: { kind: "copy_link", ref: best.source === "other" ? null : best.source, label: COPY_LABELS[best.source]! },
    });
  }

  if (insights.length > 0) return insights.slice(0, 3);
  const visits = Object.values(facts.visitsBySource).some((count) => (count ?? 0) > 0);
  return [visits ? keepSharing(facts) : NOTHING_YET];
}

/** Counts for the "This week" lines on Today. */
export interface WeekFacts {
  contactClicks: number;
  pdfDownloads: number;
  visits: number;
  /** The most viewed project this week, if any was viewed. */
  topProject: { title: string; views: number } | null;
}

const times = (n: number) => (n === 1 ? "once" : `${n} times`);

/** Up to two lines for "This week" (Studio.dc.html:68-70), the first that apply, no final period. */
export function thisWeekLines(facts: WeekFacts): string[] {
  const lines: string[] = [];
  if (facts.contactClicks > 0) lines.push(`Get in touch was clicked ${times(facts.contactClicks)}`);
  if (facts.pdfDownloads > 0) lines.push(`Download PDF was used ${times(facts.pdfDownloads)}`);
  if (facts.visits > 0) lines.push(facts.visits === 1 ? "1 visit to your portfolio" : `${facts.visits} visits to your portfolio`);
  if (facts.topProject && facts.topProject.views > 0) {
    lines.push(`${shortTitle(facts.topProject.title)} was viewed ${times(facts.topProject.views)}`);
  }
  return lines.slice(0, 2);
}

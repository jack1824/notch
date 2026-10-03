import { insightsFor, NOTHING_YET, shortTitle, thisWeekLines, type InsightFacts, type InsightPlace, type InsightView } from "../analytics/insights";
import { bucketIndex, bucketLabels, FRONT_ROW_PERIODS, inWindow, studioDay, windowOf, type FrontRowPeriod, type PeriodWindow } from "../analytics/periods";
import { SHARE_REFS, SOURCE_LABELS, SOURCE_ORDER, type ShareRef } from "../analytics/sources";
import { assetLabel } from "../asset-label";
import { shortDate } from "../dates";
import { templateStageOf } from "../disciplines";
import type { Tables } from "../store/tables";
import { techPackHref, workbenchHref } from "../studio-nav";
import type { AppEvent, EventSource, Hex, Profile, Project, UUID, ViewerKind } from "../types";
import { studioSession } from "./session";

// Front Row (docs/SCREENS.md §7, FrontRow.dc.html) and Today's Front Row card, from the
// student's recorded events (src/app/api/events/route.ts; the prototype students also have
// sample visits from the seed). The same for every student and every branch: analytics when
// there are events, and the share links always. Periods are Asia/Kolkata days
// (src/lib/analytics/periods.ts); insights follow the DATA_MODEL rules (insights.ts).

export type { FrontRowPeriod } from "../analytics/periods";
export type { InsightActionView, InsightView } from "../analytics/insights";

/** A link to share: the plain portfolio link, or one tagged ?ref= so Front Row can tell where visits came from. */
export interface ShareLinkView {
  ref: ShareRef | null;
  /** "Copy portfolio link", "Copy Instagram link", "Copy LinkedIn link", "Copy QR card link". */
  label: string;
  /** The toast once copied: "Portfolio link copied". */
  copiedTitle: string;
  /** "/aditirao?ref=qr": the screen puts the site's origin before it. */
  path: string;
}

export interface FrontRowAudienceView {
  key: ViewerKind;
  /** "Visitors", "Students on Notch", or a brand viewer's role (later). */
  label: string;
  /** "37 views, Download PDF used twice, Get in touch clicked once". */
  detail: string;
  /** Only for brand viewers (later). */
  badge?: "Recruiter" | "Brand";
}

export interface FrontRowView {
  period: FrontRowPeriod;
  /** views: every page view; visits: landings (views that carry a source); brandViews: 0 until brand accounts. */
  totals: { views: number; visits: number; brandViews: number };
  series: {
    /** Views per bucket, oldest first. */
    all: number[];
    /** Brand and recruiter views per bucket: all 0 until brand accounts exist (hide the line then). */
    brand: number[];
    /** "Oct 2", or "Week of Sep 28" for the season. */
    labels: string[];
    /** The student's latest calendar entry in the window, drawn as a dashed marker. */
    marker: { index: number; label: string } | null;
    /** The chart's accessible summary. */
    summary: string;
  };
  /** The student's projects viewed in the period, most viewed first. */
  projects: { id: UUID; title: string; color: Hex; views: number }[];
  /** Where visits came from, in the fixed order, shares adding up to 100; only sources with visits. */
  sources: { source: EventSource; label: string; count: number; share: number }[];
  /** Who looked: one row per kind of viewer with views or clicks. */
  audience: FrontRowAudienceView[];
  /** The student's finished motion ads and reels, newest first, at most 4. Saves and plays are not counted (Instagram does not share them). */
  assets: { id: UUID; title: string; color: Hex; made: string; href: string }[];
  /** At most three; the "nothing yet" insight when no rule fires. */
  insights: InsightView[];
  portfolioHref: string;
  username: string;
  shareLinks: ShareLinkView[];
  /** Whether the student has any event at all (else the page shows its empty state, with the share links). */
  hasData: boolean;
  /** Whether the student has a published project (else "Publish a project from your Workbench first"). */
  hasPublished: boolean;
}

const SHARE_LABELS: Record<ShareRef, { label: string; copied: string }> = {
  instagram: { label: "Copy Instagram link", copied: "Instagram link copied" },
  linkedin: { label: "Copy LinkedIn link", copied: "LinkedIn link copied" },
  qr: { label: "Copy QR card link", copied: "QR card link copied" },
};

/** The plain portfolio link and the tagged ones, in that order. */
export function shareLinksOf(username: string): ShareLinkView[] {
  const path = `/${username}`;
  return [
    { ref: null, label: "Copy portfolio link", copiedTitle: "Portfolio link copied", path },
    ...SHARE_REFS.map((ref) => ({ ref, label: SHARE_LABELS[ref].label, copiedTitle: SHARE_LABELS[ref].copied, path: `${path}?ref=${ref}` })),
  ];
}

/** Rounds shares so they add up to 100 (largest remainder). */
export function sharesOf(counts: readonly number[]): number[] {
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (total === 0) return counts.map(() => 0);
  const exact = counts.map((count) => (count / total) * 100);
  const shares = exact.map(Math.floor);
  let left = 100 - shares.reduce((sum, share) => sum + share, 0);
  const order = exact.map((value, index) => ({ index, rest: value - Math.floor(value) })).sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) break;
    if (counts[index] === 0) continue;
    shares[index]++;
    left--;
  }
  return shares;
}

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function audienceOf(events: readonly AppEvent[]): FrontRowAudienceView[] {
  const rows: FrontRowAudienceView[] = [];
  const kinds: [ViewerKind, string][] = [
    ["anonymous", "Visitors"],
    ["student", "Students on Notch"],
  ];
  for (const [key, label] of kinds) {
    const own = events.filter((event) => event.viewer_kind === key);
    const views = own.filter((event) => event.type === "view").length;
    const pdfs = own.filter((event) => event.type === "pdf_download").length;
    const contacts = own.filter((event) => event.type === "contact_click").length;
    const parts = [
      views > 0 ? plural(views, "view", "views") : null,
      pdfs > 0 ? `Download PDF used ${times(pdfs)}` : null,
      contacts > 0 ? `Get in touch clicked ${times(contacts)}` : null,
    ].filter((part): part is string => part !== null);
    if (parts.length > 0) rows.push({ key, label, detail: parts.join(", ") });
  }
  // Brand viewers (later, with brand accounts): one row each, from viewer_meta.
  for (const event of events.filter((candidate) => candidate.viewer_kind === "brand" && candidate.viewer_meta)) {
    const meta = event.viewer_meta!;
    const where = [meta.org_type, meta.city].filter(Boolean).join(", ");
    rows.push({
      key: "brand",
      label: meta.role ?? "Brand",
      detail: where ? `${where}. Viewed your portfolio` : "Viewed your portfolio",
      badge: meta.role && /recruit/i.test(meta.role) ? "Recruiter" : "Brand",
    });
  }
  return rows;
}

/** The facts the insight rules read, from one period's events. */
export function insightFacts(t: Tables, owner: Profile, events: readonly AppEvent[]): InsightFacts {
  const published = t.projects
    .filter((project) => project.owner_id === owner.id && project.published_at !== null)
    .sort((a, b) => a.sort_order - b.sort_order);
  const projects = new Map(published.map((project) => [project.id, project]));
  const viewsByProject: Record<UUID, number> = {};
  const visitsBySource: Partial<Record<EventSource, number>> = {};
  const techPack = { total: 0, samples: 0 };
  const others = new Map<string, { total: number; samples: number }>();
  for (const event of events) {
    if (event.type !== "view") continue;
    if (event.source) visitsBySource[event.source] = (visitsBySource[event.source] ?? 0) + 1;
    if (event.project_id === null) continue;
    viewsByProject[event.project_id] = (viewsByProject[event.project_id] ?? 0) + 1;
    const project = projects.get(event.project_id);
    if (!project || !event.stage_ms) continue;
    for (const [stage, ms] of Object.entries(event.stage_ms)) {
      if (ms < 1000) continue;
      const isTechPack = templateStageOf(project.discipline, stage)?.tools.includes("tech_pack") ?? false;
      const bucket = isTechPack ? techPack : (others.get(stage) ?? others.set(stage, { total: 0, samples: 0 }).get(stage)!);
      bucket.total += ms;
      bucket.samples += 1;
    }
  }
  return {
    published: published.map((project) => ({
      id: project.id,
      title: project.title,
      sortOrder: project.sort_order,
      hasTechPack: t.tech_packs.some((pack) => pack.project_id === project.id),
    })),
    viewsByProject,
    chapterTimes: {
      techPack: { avgMs: techPack.samples > 0 ? techPack.total / techPack.samples : 0, samples: techPack.samples },
      others: [...others.entries()].map(([stage, bucket]) => ({ stage, avgMs: bucket.total / bucket.samples, samples: bucket.samples })),
    },
    visitsBySource,
  };
}

function summaryOf(window: PeriodWindow, all: readonly number[], labels: readonly string[]): string {
  const total = all.reduce((sum, count) => sum + count, 0);
  const span = window.period === "7d" ? "the last 7 days" : window.period === "30d" ? "the last 30 days" : "the last 26 weeks";
  if (total === 0) return `No views in ${span}`;
  const top = all.reduce((best, count, index) => (count > all[best] ? index : best), 0);
  const when = window.days === 1 ? `on ${labels[top]}` : `in the ${labels[top].toLowerCase()}`;
  return `Views over ${span}: ${total} in all, the most ${when} (${all[top]})`;
}

/** One period of the student's Front Row. `now` fixes the window (Asia/Kolkata days). */
export function frontRowView(t: Tables, owner: Profile, period: FrontRowPeriod, now: Date): FrontRowView {
  const all = t.events.filter((event) => event.owner_id === owner.id);
  const window = windowOf(period, now);
  const events = all.filter((event) => inWindow(event.created_at, window));
  const views = events.filter((event) => event.type === "view");
  const own = new Map<UUID, Project>(t.projects.filter((project) => project.owner_id === owner.id).map((project) => [project.id, project]));

  const series = window.starts.map(() => 0);
  const brand = window.starts.map(() => 0);
  for (const view of views) {
    const index = bucketIndex(view.created_at, window);
    if (index < 0) continue;
    series[index]++;
    if (view.viewer_kind === "brand") brand[index]++;
  }
  const labels = bucketLabels(window);
  const entry = t.calendar_entries
    .filter((candidate) => candidate.owner_id === owner.id && candidate.date && candidate.date >= window.first && candidate.date <= window.last)
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))[0];

  const byProject = new Map<UUID, number>();
  for (const view of views) if (view.project_id && own.has(view.project_id)) byProject.set(view.project_id, (byProject.get(view.project_id) ?? 0) + 1);

  const landings = SOURCE_ORDER.map((source) => views.filter((view) => view.source === source).length);
  const shares = sharesOf(landings);

  const username = owner.username;
  return {
    period,
    totals: {
      views: views.length,
      visits: views.filter((view) => view.source !== null).length,
      brandViews: views.filter((view) => view.viewer_kind === "brand").length,
    },
    series: {
      all: series,
      brand,
      labels,
      marker: entry?.date ? { index: bucketIndex(`${entry.date}T12:00:00+05:30`, window), label: entry.title } : null,
      summary: summaryOf(window, series, labels),
    },
    projects: [...byProject.entries()]
      .map(([id, count]) => ({ id, title: own.get(id)!.title, color: own.get(id)!.color, views: count }))
      .sort((a, b) => b.views - a.views || a.title.localeCompare(b.title)),
    sources: SOURCE_ORDER.flatMap((source, index) =>
      landings[index] > 0 ? [{ source, label: SOURCE_LABELS[source], count: landings[index], share: shares[index] }] : [],
    ),
    audience: audienceOf(events),
    assets: t.generated_assets
      .filter((asset) => asset.owner_id === owner.id && asset.status === "ready" && asset.storage_path && own.has(asset.project_id))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 4)
      .map((asset) => ({
        id: asset.id,
        title: assetLabel(asset),
        color: own.get(asset.project_id)!.color,
        made: `Made ${shortDate(studioDay(asset.created_at))}`,
        href: workbenchHref(asset.project_id),
      })),
    insights: insightsFor(insightFacts(t, owner, events), "front_row", techPackHref),
    portfolioHref: `/${username}`,
    username,
    shareLinks: shareLinksOf(username),
    hasData: all.length > 0,
    hasPublished: [...own.values()].some((project) => project.published_at !== null),
  };
}

/** Every period at once (one store read): the page switches periods without a round trip. */
export function frontRowViews(t: Tables, owner: Profile, now: Date): Record<FrontRowPeriod, FrontRowView> {
  return Object.fromEntries(FRONT_ROW_PERIODS.map((period) => [period, frontRowView(t, owner, period, now)])) as Record<
    FrontRowPeriod,
    FrontRowView
  >;
}

export async function getFrontRowViews(): Promise<Record<FrontRowPeriod, FrontRowView>> {
  const { t, owner } = await studioSession();
  return frontRowViews(t, owner, new Date());
}

/** Today's Front Row card (Studio.dc.html:60-72): the lead insight of the last 30 days and This week. */
export interface TodayFrontRowView {
  /** Never null: the "nothing yet" insight when no rule fires. */
  insight: InsightView;
  /** Up to two lines from the last 7 days; [] when nothing happened. */
  thisWeek: string[];
  portfolioHref: string;
  /** The portfolio link and the tagged ones, for the card's copy action. */
  shareLinks: ShareLinkView[];
  hasPublished: boolean;
}

export function todayFrontRow(t: Tables, owner: Profile, now: Date, place: InsightPlace = "today"): TodayFrontRowView {
  const all = t.events.filter((event) => event.owner_id === owner.id);
  const month = all.filter((event) => inWindow(event.created_at, windowOf("30d", now)));
  const week = all.filter((event) => inWindow(event.created_at, windowOf("7d", now)));
  const weekViews = week.filter((event) => event.type === "view");
  const perProject = new Map<UUID, number>();
  for (const view of weekViews) if (view.project_id) perProject.set(view.project_id, (perProject.get(view.project_id) ?? 0) + 1);
  const [topId, topViews] = [...perProject.entries()].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  const topProject = topId ? t.projects.find((project) => project.id === topId && project.owner_id === owner.id) : undefined;
  return {
    insight: insightsFor(insightFacts(t, owner, month), place, techPackHref)[0] ?? NOTHING_YET,
    thisWeek: thisWeekLines({
      contactClicks: week.filter((event) => event.type === "contact_click").length,
      pdfDownloads: week.filter((event) => event.type === "pdf_download").length,
      visits: weekViews.filter((view) => view.source !== null).length,
      topProject: topProject ? { title: shortTitle(topProject.title), views: topViews } : null,
    }),
    portfolioHref: `/${owner.username}`,
    shareLinks: shareLinksOf(owner.username),
    hasPublished: t.projects.some((project) => project.owner_id === owner.id && project.published_at !== null),
  };
}

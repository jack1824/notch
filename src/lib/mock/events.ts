import { countedStages } from "../progress";
import type { Tables } from "../store/tables";
import type { AppEvent, EventSource, Profile, Project, UUID, ViewerKind } from "../types";
import { profiles as seedProfiles } from "./index";

// Sample portfolio visits for the prototype students (the user's call, 2026-10-03: Front Row
// shows analytics for Aditi and Kabir from the start). Seed data only: the seed and store
// step 5 add these rows, and product code reads events like any recorded ones
// (src/lib/data/front-row.ts). Real visits are recorded by POST /api/events.
//
// Visits are spread over the 26 weeks before `now` (the Front Row season), a little busier
// towards today, landing on the portfolio home or a published project from Instagram, QR
// cards, LinkedIn, other sites or directly; some go on to a second project, and a few use
// Download PDF or Get in touch. A seeded random sequence per student, so the same student
// and day always give the same rows.

const DAY_MS = 86_400_000;
const SEASON_DAYS = 26 * 7;

/** The seed's students: only they get sample visits, never a student made in the Studio. */
const PROTOTYPE_IDS: ReadonlySet<UUID> = new Set(seedProfiles.map((profile) => profile.id));

/** Where visits come from, with how often (out of 100). */
const SOURCE_WEIGHTS: readonly [EventSource, number][] = [
  ["instagram", 38],
  ["qr", 16],
  ["linkedin", 14],
  ["other", 12],
  ["direct", 20],
];

/** mulberry32: a small seeded random number generator, 0 to 1. */
function randomFrom(seed: string): () => number {
  let state = [...seed].reduce((hash, char) => (Math.imul(hash, 31) + char.charCodeAt(0)) | 0, 2166136261);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(random: () => number, weighted: readonly [T, number][]): T {
  const total = weighted.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = random() * total;
  for (const [value, weight] of weighted) {
    roll -= weight;
    if (roll < 0) return value;
  }
  return weighted[weighted.length - 1][0];
}

/** The chapters a project page shows: counted stages with text or pictures, by key. */
function chapterKeys(t: Tables, project: Project): string[] {
  const stages = countedStages(t.project_stages.filter((stage) => stage.project_id === project.id));
  return stages
    .filter(
      (stage) =>
        Boolean(stage.title || stage.body) ||
        t.project_items.some((link) => link.project_id === project.id && link.stage === stage.stage),
    )
    .map((stage) => stage.stage);
}

/** One student's sample visits, oldest first, numbered from `firstId`. */
function visitsFor(t: Tables, owner: Profile, published: Project[], now: Date, firstId: number): AppEvent[] {
  const random = randomFrom(owner.id);
  const events: AppEvent[] = [];
  // The lead project (first on the portfolio) draws the most visits; the rest share the others.
  const projectWeights = published.map((project, index): [Project | null, number] => [project, index === 0 ? 6 : 2]);
  const landings: [Project | null, number][] = [[null, 4], ...projectWeights];
  // Busier with more to see: about 1 a day for one project, more for a full portfolio.
  const daily = Math.min(4, 0.8 + published.length * 0.6);
  let id = firstId;

  const push = (row: Omit<AppEvent, "id" | "owner_id" | "viewer_meta">) => {
    events.push({ id: id++, owner_id: owner.id, viewer_meta: null, ...row });
  };

  for (let day = SEASON_DAYS - 1; day >= 0; day--) {
    // Rising towards today, with quieter and busier days.
    const trend = 0.45 + 0.55 * (1 - day / SEASON_DAYS);
    const visits = Math.floor(daily * trend * (0.4 + random() * 1.4));
    for (let visit = 0; visit < visits; visit++) {
      // Daytime in India: 08:00 to 23:00 IST (02:30 to 17:30 UTC).
      const minutes = 150 + Math.floor(random() * 900);
      let at = now.getTime() - day * DAY_MS - (now.getTime() % DAY_MS) + minutes * 60_000;
      if (at > now.getTime()) at = now.getTime() - Math.floor(random() * 3_600_000) - 60_000;
      const viewer: ViewerKind = random() < 0.12 ? "student" : "anonymous";
      let source: EventSource | null = pick(random, SOURCE_WEIGHTS);
      const pages = random() < 0.35 ? 2 : 1;
      let landing = pick(random, landings);
      for (let page = 0; page < pages; page++) {
        const project = page === 0 ? landing : (published.find((candidate) => candidate.id !== landing?.id) ?? null);
        if (page > 0 && !project) break;
        const keys = project ? chapterKeys(t, project) : [];
        const stageMs: Record<string, number> | null =
          keys.length > 0
            ? Object.fromEntries(
                keys.slice(0, 1 + Math.floor(random() * keys.length)).map((key) => [key, 1500 + Math.floor(random() * 30_000)]),
              )
            : null;
        const reading = stageMs ? Object.values(stageMs).reduce((sum, ms) => sum + ms, 0) : 0;
        const created = new Date(at).toISOString();
        push({
          project_id: project?.id ?? null,
          type: "view",
          source,
          viewer_kind: viewer,
          duration_ms: reading + 4000 + Math.floor(random() * 20_000),
          stage_ms: stageMs,
          created_at: created,
        });
        if (project && random() < 0.05) {
          push({ project_id: project.id, type: "pdf_download", source, viewer_kind: viewer, duration_ms: null, stage_ms: null, created_at: created });
        }
        if (random() < 0.03) {
          push({ project_id: project?.id ?? null, type: "contact_click", source, viewer_kind: viewer, duration_ms: null, stage_ms: null, created_at: created });
        }
        // Later views of the same visit carry no source (src/lib/analytics/sources.ts).
        source = null;
        at += 60_000 + Math.floor(random() * 240_000);
        landing = project;
      }
    }
  }
  return events.sort((a, b) => a.created_at.localeCompare(b.created_at)).map((event, index) => ({ ...event, id: firstId + index }));
}

/**
 * Sample visits for each prototype student in `t` who has a published project and no events
 * yet, numbered after the events there are. A student made in the Studio never gets any.
 */
export function sampleEvents(t: Tables, now: Date): AppEvent[] {
  let next = t.events.reduce((max, event) => Math.max(max, event.id), 0) + 1;
  const rows: AppEvent[] = [];
  for (const owner of t.profiles) {
    if (!PROTOTYPE_IDS.has(owner.id)) continue;
    if (t.events.some((event) => event.owner_id === owner.id)) continue;
    const published = t.projects
      .filter((project) => project.owner_id === owner.id && project.published_at !== null)
      .sort((a, b) => a.sort_order - b.sort_order);
    if (published.length === 0) continue;
    const visits = visitsFor(t, owner, published, now, next);
    next += visits.length;
    rows.push(...visits);
  }
  return rows;
}

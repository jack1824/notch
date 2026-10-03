import { describe, expect, it } from "vitest";
import { ID, SHOWCASE_ID } from "../mock";
import { appendEvent, setVisitTimes } from "../store/edits-events";
import { buildSeed } from "../store/seed";
import type { Tables } from "../store/tables";
import { frontRowView, frontRowViews, sharesOf, todayFrontRow } from "./front-row";
import { studentOf } from "./session";

// Front Row from events, for any student: the prototype students' sample visits, synthetic
// events with known numbers, and a new student with none.

const NOW = new Date("2026-10-03T06:00:00Z");

/** The seed with no events, so a test's own events are all there are. */
function quiet(): Tables {
  const t = buildSeed(NOW);
  t.events = [];
  return t;
}

function view(t: Tables, ownerId: string, projectId: string | null, source: Parameters<typeof appendEvent>[1]["source"], at: string) {
  return appendEvent(t, { owner_id: ownerId, project_id: projectId, type: "view", source, viewer_kind: "anonymous" }, at);
}

describe("frontRowView", () => {
  it("shows the sample visits for both prototype students, the same for both branches", () => {
    const t = buildSeed(NOW);
    for (const username of ["aditirao", "kabirmenon"]) {
      const views = frontRowViews(t, studentOf(t, username), NOW);
      expect(views.season.hasData, username).toBe(true);
      expect(views.season.totals.views).toBeGreaterThan(0);
      expect(views.season.series.all).toHaveLength(26);
      expect(views["30d"].series.all).toHaveLength(30);
      expect(views.season.sources.reduce((sum, source) => sum + source.share, 0)).toBe(100);
      expect(views.season.shareLinks.map((link) => link.path)).toEqual([`/${username}`, `/${username}?ref=instagram`, `/${username}?ref=linkedin`, `/${username}?ref=qr`]);
      expect(views.season.insights.length).toBeGreaterThan(0);
    }
  });

  it("counts views, visits, sources, projects, the audience and the marker from the rows", () => {
    const t = quiet();
    const aditi = studentOf(t, "aditirao");
    const today = "2026-10-03T05:00:00Z";
    for (let i = 0; i < 4; i++) view(t, ID.aditi, ID.project.monsoon, "qr", today);
    view(t, ID.aditi, null, "instagram", "2026-10-02T05:00:00Z");
    view(t, ID.aditi, SHOWCASE_ID.project.chettinad, null, today);
    const leave = view(t, ID.aditi, ID.project.monsoon, null, today);
    setVisitTimes(t, leave, 9000, { application: 8000 });
    appendEvent(t, { owner_id: ID.aditi, project_id: ID.project.monsoon, type: "pdf_download", source: null, viewer_kind: "anonymous" }, today);
    appendEvent(t, { owner_id: ID.aditi, project_id: null, type: "view", source: "linkedin", viewer_kind: "student" }, today);
    view(t, SHOWCASE_ID.kabir, null, "qr", today);
    t.calendar_entries.push({ id: "c", owner_id: ID.aditi, date: "2026-09-30", title: "Crit", kind: "personal" });

    const week = frontRowView(t, aditi, "7d", NOW);
    expect(week.totals).toEqual({ views: 8, visits: 6, brandViews: 0 });
    expect(week.series.all.reduce((sum, n) => sum + n, 0)).toBe(8);
    expect(week.series.all[6]).toBe(7);
    expect(week.series.marker).toEqual({ index: 3, label: "Crit" });
    expect(week.series.summary).toBe("Views over the last 7 days: 8 in all, the most on Oct 3 (7)");
    expect(week.projects.map((project) => [project.id, project.views])).toEqual([
      [ID.project.monsoon, 5],
      [SHOWCASE_ID.project.chettinad, 1],
    ]);
    expect(week.sources.map((source) => [source.source, source.count])).toEqual([
      ["instagram", 1],
      ["qr", 4],
      ["linkedin", 1],
    ]);
    expect(week.sources.reduce((sum, source) => sum + source.share, 0)).toBe(100);
    for (const source of week.sources) expect(Math.abs(source.share - (source.count / 6) * 100)).toBeLessThan(1);
    expect(week.audience).toEqual([
      { key: "anonymous", label: "Visitors", detail: "7 views, Download PDF used once" },
      { key: "student", label: "Students on Notch", detail: "1 view" },
    ]);
    expect(week.insights[0]).toMatchObject({ rule: 3, text: "Your QR cards brought 4 visits." });
    expect(frontRowView(t, studentOf(t, "kabirmenon"), "7d", NOW).totals.views).toBe(1);
  });

  it("is empty but useful for a student with no events: share links, the nothing yet insight", () => {
    const t = quiet();
    t.profiles.push({ ...t.profiles[0], id: "new", username: "newstudent" });
    const fresh = frontRowView(t, studentOf(t, "newstudent"), "30d", NOW);
    expect(fresh).toMatchObject({ hasData: false, hasPublished: false, projects: [], sources: [], audience: [], assets: [] });
    expect(fresh.totals).toEqual({ views: 0, visits: 0, brandViews: 0 });
    expect(fresh.series.summary).toBe("No views in the last 30 days");
    expect(fresh.insights).toEqual([{ rule: 4, text: "Share your portfolio link to start seeing who looks.", action: { kind: "copy_link", ref: null, label: "Copy portfolio link" } }]);
    expect(fresh.shareLinks[0].path).toBe("/newstudent");
  });

  it("lists only finished assets with a file", () => {
    const t = quiet();
    t.generated_assets.push(
      { id: "a1", owner_id: ID.aditi, project_id: ID.project.monsoon, kind: "motion_ad", status: "ready", storage_path: `${ID.aditi}/a1.mp4`, settings: { text: "Monsoon", format: "reel", length_s: 10 }, created_at: "2026-09-27T14:30:00Z" },
      { id: "a2", owner_id: ID.aditi, project_id: ID.project.monsoon, kind: "reel", status: "rendering", storage_path: null, settings: {}, created_at: "2026-09-28T14:30:00Z" },
    );
    expect(frontRowView(t, studentOf(t, "aditirao"), "30d", NOW).assets).toEqual([
      { id: "a1", title: "Monsoon, Reel 10 s", color: "#8E3328", made: "Made Sep 27", href: `/studio/workbench/${ID.project.monsoon}` },
    ]);
  });
});

describe("todayFrontRow", () => {
  it("gives the lead insight in Today's words and This week from the last 7 days", () => {
    const t = quiet();
    const aditi = studentOf(t, "aditirao");
    for (let i = 0; i < 12; i++) view(t, ID.aditi, SHOWCASE_ID.project.kora, i < 3 ? "instagram" : null, "2026-10-02T05:00:00Z");
    view(t, ID.aditi, ID.project.monsoon, null, "2026-10-02T05:00:00Z");
    appendEvent(t, { owner_id: ID.aditi, project_id: null, type: "contact_click", source: null, viewer_kind: "anonymous" }, "2026-10-01T05:00:00Z");
    const card = todayFrontRow(t, aditi, NOW);
    expect(card.insight.action).toMatchObject({ kind: "move_to_front", projectId: SHOWCASE_ID.project.kora, label: "Move it to the top" });
    expect(card.thisWeek).toEqual(["Get in touch was clicked once", "3 visits to your portfolio"]);
    expect(card.portfolioHref).toBe("/aditirao");
  });

  it("rounds shares to 100", () => {
    expect(sharesOf([1, 1, 1])).toEqual([34, 33, 33]);
    expect(sharesOf([0, 0])).toEqual([0, 0]);
    expect(sharesOf([2, 0, 1]).reduce((a, b) => a + b, 0)).toBe(100);
  });
});

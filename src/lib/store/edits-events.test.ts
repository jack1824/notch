import { describe, expect, it } from "vitest";
import { ID, SHOWCASE_ID } from "../mock";
import { buildSeed } from "./seed";
import { createStudent } from "./edits-profile";
import { appendEvent, clearEvents, EVENT_RETENTION_DAYS, eventTarget, pruneEvents, setVisitTimes, viewerKindOf } from "./edits-events";

const NOW = new Date("2026-10-03T10:00:00Z");

describe("the events table's edits", () => {
  it("resolves a hit to a published page only", () => {
    const t = buildSeed(NOW);
    expect(eventTarget(t, "aditirao", null)?.project).toBeNull();
    expect(eventTarget(t, "aditirao", "monsoon-reworked-in-khadi")?.project?.id).toBe(ID.project.monsoon);
    expect(eventTarget(t, "aditirao", "kolam-knitted")).toBeNull(); // not published
    expect(eventTarget(t, "aditirao", "indigo-workwear-zero-waste")).toBeNull(); // another student's
    expect(eventTarget(t, "nobody", null)).toBeNull();
  });

  it("counts a portfolio home only once something is published on it", () => {
    const t = buildSeed(NOW);
    const fresh = createStudent(t, { fullName: "Fresh Student" }, { now: NOW.toISOString(), newId: () => "fresh-student" });
    expect(eventTarget(t, fresh.username, null)).toBeNull();
    const kolam = t.projects.find((project) => project.id === ID.project.kolam)!;
    kolam.owner_id = fresh.id;
    kolam.published_at = NOW.toISOString();
    expect(eventTarget(t, fresh.username, null)).toEqual({ owner: fresh, project: null });
  });

  it("never counts the owner, calls another student a student, and anyone else anonymous", () => {
    const t = buildSeed(NOW);
    const aditi = t.profiles.find((profile) => profile.username === "aditirao")!;
    expect(viewerKindOf(t, aditi, "aditirao")).toBeNull();
    expect(viewerKindOf(t, aditi, "kabirmenon")).toBe("student");
    expect(viewerKindOf(t, aditi, undefined)).toBe("anonymous");
    expect(viewerKindOf(t, aditi, "ghost")).toBe("anonymous");
  });

  it("numbers new events after the last and keeps the larger visit times on views only", () => {
    const t = buildSeed(NOW);
    const last = Math.max(...t.events.map((event) => event.id));
    const id = appendEvent(t, { owner_id: ID.aditi, project_id: ID.project.monsoon, type: "view", source: "qr", viewer_kind: "anonymous" }, NOW.toISOString());
    expect(id).toBe(last + 1);
    expect(t.events.at(-1)).toMatchObject({ id, stage_ms: null, duration_ms: null, viewer_meta: null });
    expect(setVisitTimes(t, id, 5000, { application: 4000, mood: 900 })).toBe(true);
    expect(setVisitTimes(t, id, 3000, { application: 2000, final: 99_999_999 })).toBe(true);
    expect(t.events.at(-1)).toMatchObject({ duration_ms: 5000, stage_ms: { application: 4000, mood: 900, final: 1_800_000 } });
    const click = appendEvent(t, { owner_id: ID.aditi, project_id: null, type: "contact_click", source: null, viewer_kind: "anonymous" }, NOW.toISOString());
    expect(setVisitTimes(t, click, 5000, undefined)).toBe(false);
    expect(setVisitTimes(t, 9_999_999, 5000, undefined)).toBe(false);
  });

  it("drops events past their retention, and clears every one for /dev", () => {
    const t = buildSeed(NOW);
    t.events.push({ ...t.events[0], id: 99_999, owner_id: SHOWCASE_ID.project.kabirIndigo, created_at: new Date(NOW.getTime() - (EVENT_RETENTION_DAYS + 1) * 86_400_000).toISOString() });
    expect(pruneEvents(t, NOW)).toBe(1);
    expect(t.events.some((event) => event.id === 99_999)).toBe(false);
    const count = t.events.length;
    expect(clearEvents(t)).toBe(count);
    expect(t.events).toEqual([]);
  });
});

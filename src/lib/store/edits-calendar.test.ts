import { describe, expect, it } from "vitest";
import { comingUpView } from "../data/coming-up";
import { studentOf } from "../data/session";
import { ID } from "../mock";
import { addCalendarEntry, removeCalendarEntry, updateCalendarEntry } from "./edits-calendar";
import { updateProjectDetails, type EditContext } from "./edits";
import { buildSeed } from "./seed";

const NOW = new Date("2026-10-03T10:00:00Z");
let ids = 0;
const ctx: EditContext = { now: NOW.toISOString(), newId: () => `cal-${++ids}` };

describe("calendar entries and Coming up", () => {
  it("adds, edits and removes the student's own dates, with plain refusals", () => {
    const t = buildSeed(NOW);
    const aditi = studentOf(t, "aditirao");
    const kabir = studentOf(t, "kabirmenon");
    const entry = addCalendarEntry(t, aditi, { title: "  Portfolio   review ", kind: "personal", date: "2026-10-04" }, ctx);
    expect(entry).toMatchObject({ title: "Portfolio review", kind: "personal", date: "2026-10-04", owner_id: aditi.id });
    expect(comingUpView(t, aditi, NOW).entries[0]).toMatchObject({ id: entry.id, dateLabel: "Oct 4", kind: "personal" });
    updateCalendarEntry(t, aditi, entry.id, { title: "Portfolio review", kind: "industry", date: null });
    const rows = comingUpView(t, aditi, NOW).entries;
    expect(rows.find((row) => row.id === entry.id)).toMatchObject({ dateLabel: "[date]", kind: "industry" });
    expect(rows.findIndex((row) => row.id === entry.id)).toBeGreaterThan(rows.findLastIndex((row) => row.date !== null));
    expect(() => addCalendarEntry(t, aditi, { title: " ", kind: "personal", date: "2026-10-04" }, ctx)).toThrow("Say what the date is for.");
    expect(() => addCalendarEntry(t, aditi, { title: "Jury", kind: "personal", date: null }, ctx)).toThrow("Choose a date.");
    expect(() => addCalendarEntry(t, aditi, { title: "Jury", kind: "personal", date: "2026-02-31" }, ctx)).toThrow("That date is not valid.");
    expect(() => updateCalendarEntry(t, kabir, entry.id, { title: "Mine", kind: "industry", date: null })).toThrow("That date is not in your calendar.");
    removeCalendarEntry(t, aditi, entry.id);
    expect(t.calendar_entries.some((row) => row.id === entry.id)).toBe(false);
    expect(() => removeCalendarEntry(t, aditi, entry.id)).toThrow("That date is not in your calendar.");
  });

  it("shows dates from today on, due dates linked to their project, undated last, past ones hidden", () => {
    const t = buildSeed(NOW);
    const aditi = studentOf(t, "aditirao");
    addCalendarEntry(t, aditi, { title: "Yesterday's crit", kind: "personal", date: "2026-10-02" }, ctx);
    updateProjectDetails(t, aditi, ID.project.kolam, { due_date: "2026-10-09" }, ctx);
    const { entries, total } = comingUpView(t, aditi, NOW);
    expect(total).toBe(entries.length);
    expect(entries.some((entry) => entry.title === "Yesterday's crit")).toBe(false);
    const due = entries.find((entry) => entry.kind === "due");
    expect(due).toMatchObject({ title: "Kolam, knitted due", dateLabel: "Oct 9", href: `/studio/workbench/${ID.project.kolam}` });
    const dated = entries.filter((entry) => entry.date);
    expect(dated.map((entry) => entry.date)).toEqual([...dated.map((entry) => entry.date)].sort());
    expect(entries.findIndex((entry) => entry.date === null)).toBeGreaterThan(entries.findLastIndex((entry) => entry.date !== null));
    // A due date on an entry's day is left out (the entry names the day).
    updateProjectDetails(t, aditi, ID.project.kolam, { due_date: "2026-10-14" }, ctx);
    expect(comingUpView(t, aditi, NOW).entries.some((entry) => entry.kind === "due" && entry.date === "2026-10-14")).toBe(false);
  });

  it("is empty for a new student", () => {
    const t = buildSeed(NOW);
    t.profiles.push({ ...t.profiles[0], id: "new", username: "newstudent" });
    expect(comingUpView(t, studentOf(t, "newstudent"), NOW)).toEqual({ entries: [], total: 0 });
  });
});

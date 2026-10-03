import { describe, expect, it } from "vitest";
import { createProject, type EditContext } from "../store/edits";
import { addCalendarEntry } from "../store/edits-calendar";
import { createStudent } from "../store/edits-profile";
import { buildSeed } from "../store/seed";
import type { Tables } from "../store/tables";
import type { Profile } from "../types";
import { calendarView, comingUpView, relativeDay } from "./coming-up";

// Coming up on Today and the Calendar page, for any student: a new one with dates of their own.

const NOW = new Date("2026-10-03T06:00:00Z");
let ids = 0;
const ctx: EditContext = { now: NOW.toISOString(), newId: () => `cal-${++ids}` };

function freshStudent(): { t: Tables; owner: Profile } {
  const t = buildSeed(NOW);
  const owner = createStudent(t, { fullName: "Calendar Student", discipline: "fashion_design" }, ctx);
  return { t, owner };
}

describe("comingUpView", () => {
  it("hides past dates, sorts by day, puts undated industry dates last and links due dates to their project", () => {
    const { t, owner } = freshStudent();
    addCalendarEntry(t, owner, { title: "Crit", kind: "personal", date: "2026-10-02" }, ctx);
    addCalendarEntry(t, owner, { title: "Fashion week", kind: "industry", date: null }, ctx);
    addCalendarEntry(t, owner, { title: "Jury", kind: "personal", date: "2026-10-20" }, ctx);
    addCalendarEntry(t, owner, { title: "Review", kind: "personal", date: "2026-10-03" }, ctx);
    const project = createProject(t, owner, { title: "Denim, cut close", color: "#3D4F6B" }, ctx);
    project.due_date = "2026-10-10";
    const { entries, total } = comingUpView(t, owner, NOW);
    expect(entries.map((row) => row.title)).toEqual(["Review", "Denim, cut close due", "Jury", "Fashion week"]);
    expect(total).toBe(4);
    const due = entries[1];
    expect(due.kind).toBe("due");
    expect(due.href).toBe(`/studio/workbench/${project.id}`);
    expect(entries[3].dateLabel).toBe("[date]");
  });

  it("leaves out a due date on a day that already has an entry", () => {
    const { t, owner } = freshStudent();
    const project = createProject(t, owner, { title: "Denim", color: "#3D4F6B" }, ctx);
    project.due_date = "2026-10-20";
    addCalendarEntry(t, owner, { title: "Jury", kind: "personal", date: "2026-10-20" }, ctx);
    expect(comingUpView(t, owner, NOW).entries.map((row) => row.title)).toEqual(["Jury"]);
  });

  it("is empty for a new student, and never shows another student's dates", () => {
    const { t, owner } = freshStudent();
    expect(comingUpView(t, owner, NOW)).toEqual({ entries: [], total: 0 });
    const other = createStudent(t, { fullName: "Other Student", discipline: "textile_design" }, ctx);
    addCalendarEntry(t, other, { title: "Theirs", kind: "personal", date: "2026-10-20" }, ctx);
    expect(comingUpView(t, owner, NOW).total).toBe(0);
  });
});

describe("calendarView", () => {
  it("groups what is ahead by month, keeps unconfirmed and past dates apart", () => {
    const { t, owner } = freshStudent();
    addCalendarEntry(t, owner, { title: "Old crit", kind: "personal", date: "2026-09-01" }, ctx);
    addCalendarEntry(t, owner, { title: "Crit", kind: "personal", date: "2026-10-02" }, ctx);
    addCalendarEntry(t, owner, { title: "Jury", kind: "personal", date: "2026-10-14" }, ctx);
    addCalendarEntry(t, owner, { title: "Show", kind: "industry", date: "2026-11-02" }, ctx);
    addCalendarEntry(t, owner, { title: "Competition", kind: "industry", date: null }, ctx);
    const view = calendarView(t, owner, NOW);
    expect(view.months.map((month) => [month.label, month.rows.map((row) => row.title)])).toEqual([
      ["October 2026", ["Jury"]],
      ["November 2026", ["Show"]],
    ]);
    expect(view.months[0].rows[0]).toMatchObject({ dayLabel: "Wed, Oct 14", relative: "In 11 days" });
    expect(view.unconfirmed.map((row) => [row.title, row.dayLabel, row.relative])).toEqual([["Competition", "[date]", ""]]);
    expect(view.past.map((row) => [row.title, row.relative])).toEqual([
      ["Crit", "Yesterday"],
      ["Old crit", "5 weeks ago"],
    ]);
    expect(view.entryCount).toBe(5);
  });

  it("is empty for a new student", () => {
    const { t, owner } = freshStudent();
    expect(calendarView(t, owner, NOW)).toEqual({ months: [], unconfirmed: [], past: [], entryCount: 0 });
  });
});

describe("relativeDay", () => {
  it("says how far a day is in plain words", () => {
    expect(relativeDay("2026-10-03", "2026-10-03")).toBe("Today");
    expect(relativeDay("2026-10-04", "2026-10-03")).toBe("Tomorrow");
    expect(relativeDay("2026-10-02", "2026-10-03")).toBe("Yesterday");
    expect(relativeDay("2026-10-08", "2026-10-03")).toBe("In 5 days");
    expect(relativeDay("2026-10-24", "2026-10-03")).toBe("In 3 weeks");
    expect(relativeDay("2026-12-20", "2026-10-03")).toBe("In 3 months");
    expect(relativeDay("2026-09-19", "2026-10-03")).toBe("2 weeks ago");
  });
});

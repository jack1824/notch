import { describe, expect, it } from "vitest";
import { ADITI_BRIEF, aditiContext, TEXTILE_STAGES } from "../eval/fixtures";
import {
  addDays,
  briefDecoder,
  briefDecoderInput,
  datesWritten,
  daysBetween,
  isEmptyDecode,
  isJuryDay,
  juryDateOf,
  midReviewWeek,
  planWindow,
  usesBriefNumbers,
  weekDates,
  weekOf,
  writtenDate,
  type BriefDecoderOutput,
} from "./brief-decoder";

const ctx = aditiContext(); // today 2026-10-02, project jury 2026-12-18 (11 weeks)
const input = briefDecoderInput.parse({ brief: ADITI_BRIEF, stages: TEXTILE_STAGES });

const milestone = (week_from: number, week_to: number, task: string, stage: string | null = null) => ({
  week_from,
  week_to,
  task,
  stage,
  starts_on: null,
  ends_on: null,
});

/** The Assistant.dc.html card (lines 98-112) as the model would return it. */
const card = (over: Partial<BriefDecoderOutput> = {}): BriefDecoderOutput => ({
  requirements: [],
  deliverables: [
    { text: "6 fabric developments, minimum", count: 6, unit: "fabric developments" },
    { text: "Final range: garments or home products", count: null, unit: null },
    { text: "Portfolio, sample book, final display", count: null, unit: null },
  ],
  constraints: ["Natural or low-impact processes only", "Direct work with one craft cluster, documented"],
  questions_for_faculty: ['Does "6 developments" mean 6 prints, or can weaves count?', "How many final products are expected in the range?"],
  dates_in_brief: [],
  milestones: [
    milestone(1, 2, "Cluster visit, craft study", "research"),
    milestone(3, 3, "Mood, color, motifs", "mood"),
    milestone(4, 6, "Developments and sampling", "develop"),
    milestone(7, 7, "Mid review"),
    milestone(8, 10, "Application and final pieces", "application"),
    milestone(11, 11, "Portfolio, sample book, display", "final"),
  ],
  checklist_additions: [{ stage: "develop", label: "6 fabric developments" }],
  unreadable: null,
  ...over,
});

describe("brief_decoder: weeks and dates", () => {
  it("counts days and adds them across months and years", () => {
    expect(daysBetween("2026-10-02", "2026-12-18")).toBe(77);
    expect(daysBetween("2026-12-18", "2026-10-02")).toBe(-77);
    expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("plans in weeks to the jury, and not at all without one or after it", () => {
    expect(planWindow("2026-10-02", "2026-12-18")).toEqual({ status: "ok", weeks: 11, juryDate: "2026-12-18" });
    expect(planWindow("2026-10-02", "2026-10-05")).toEqual({ status: "ok", weeks: 1, juryDate: "2026-10-05" });
    expect(planWindow("2026-10-02", null)).toEqual({ status: "no_jury", weeks: null, juryDate: null });
    expect(planWindow("2026-10-02", "2026-10-02")).toEqual({ status: "past", weeks: null, juryDate: "2026-10-02" });
    expect(planWindow("2026-10-02", "2026-09-20").status).toBe("past");
  });

  it("puts an event in 4 weeks in week 4, and today in week 1", () => {
    expect(weekOf("2026-10-02", "2026-10-30")).toBe(4);
    expect(weekOf("2026-10-02", "2026-10-31")).toBe(5);
    expect(weekOf("2026-10-02", "2026-10-02")).toBe(1);
    expect(weekOf("2026-10-02", "2026-10-09")).toBe(1);
  });

  it("dates weeks from today, the last ending on the jury", () => {
    expect(weekDates("2026-10-02", "2026-12-18", 1, 2)).toEqual({ starts_on: "2026-10-02", ends_on: "2026-10-16" });
    expect(weekDates("2026-10-02", "2026-12-18", 3, 3)).toEqual({ starts_on: "2026-10-17", ends_on: "2026-10-23" });
    expect(weekDates("2026-10-02", "2026-12-18", 11, 11)).toEqual({ starts_on: "2026-12-12", ends_on: "2026-12-18" });
    expect(weekDates("2026-10-02", "2026-12-15", 11, 11).ends_on).toBe("2026-12-15");
  });

  it("finds the mid review's week only between today and the jury", () => {
    const withMid = (mid: string) => briefDecoderInput.parse({ ...input, mid_review_date: mid });
    expect(midReviewWeek(withMid("2026-11-20"), ctx)).toBe(7);
    expect(midReviewWeek(withMid("2026-12-30"), ctx)).toBeNull();
    expect(midReviewWeek(withMid("2026-09-30"), ctx)).toBeNull();
  });
});

describe("brief_decoder: build", () => {
  const request = (parts: ReturnType<typeof briefDecoder.build>["parts"]) => JSON.parse((parts.at(-1) as { text: string }).text).request;

  it("sends the brief and stages as material, and code's numbers in the request", () => {
    const { parts } = briefDecoder.build(input, ctx);
    const material = JSON.parse((parts[0] as { text: string }).text).material;
    expect(material.brief).toBe(ADITI_BRIEF);
    expect(material.stages).toEqual(TEXTILE_STAGES);
    expect(request(parts)).toEqual({
      task: "Decode the brief in material.brief and plan back from the jury.",
      today: "2026-10-02",
      jury_date: "2026-12-18",
      weeks_to_jury: 11,
      jury_passed: false,
      mid_review: null,
    });
  });

  it("uses the request's jury date over the project's, and says when it has passed", () => {
    expect(request(briefDecoder.build(briefDecoderInput.parse({ ...input, jury_date: "2026-09-20" }), ctx).parts)).toMatchObject({
      jury_date: "2026-09-20",
      weeks_to_jury: null,
      jury_passed: true,
    });
  });

  it("reads a stored timestamp as its date in India, and plans without dates from one that is not a date (the checker's probe)", () => {
    const stamped = aditiContext({ project: { ...ctx.project!, juryDate: "2026-12-17T18:30:00.000Z" } });
    expect(juryDateOf(input, stamped)).toBe("2026-12-18");
    expect(JSON.parse((briefDecoder.build(input, stamped).parts.at(-1) as { text: string }).text).request).toMatchObject({
      jury_date: "2026-12-18",
      weeks_to_jury: 11,
    });
    const junk = aditiContext({ project: { ...ctx.project!, juryDate: "next Friday" } });
    expect(planWindow(junk.today, junk.project!.juryDate)).toEqual({ status: "no_jury", weeks: null, juryDate: null });
    expect(JSON.parse((briefDecoder.build(input, junk).parts.at(-1) as { text: string }).text).request).toMatchObject({ jury_date: null, weeks_to_jury: null });
    const finished = briefDecoder.finish(card({ milestones: [milestone(1, 2, "Research", "research")] }), input, junk);
    expect(finished.milestones).toEqual([{ ...milestone(1, 2, "Research", "research"), starts_on: null, ends_on: null }]);
  });

  it("says there is no jury date when neither has one", () => {
    const noJury = aditiContext({ project: { ...ctx.project!, juryDate: null } });
    expect(request(briefDecoder.build(input, noJury).parts)).toMatchObject({ jury_date: null, weeks_to_jury: null, jury_passed: false });
  });

  it("gives the mid review's week", () => {
    const withMid = briefDecoderInput.parse({ ...input, mid_review_date: "2026-11-20" });
    expect(request(briefDecoder.build(withMid, ctx).parts).mid_review).toEqual({ date: "2026-11-20", week: 7 });
  });
});

describe("brief_decoder: check", () => {
  it("passes the mockup's card", () => {
    expect(briefDecoder.check(card(), input, ctx)).toEqual([]);
  });

  it("flags weeks after the jury, backwards weeks and stages the project does not have", () => {
    const issues = briefDecoder.check(
      card({
        milestones: [milestone(3, 2, "Mood"), milestone(10, 13, "Display", "display")],
        checklist_additions: [{ stage: "portfolio", label: "Portfolio" }],
      }),
      input,
      ctx,
    );
    expect(issues).toEqual([
      "milestones[0] starts in week 3 but ends in week 2.",
      'milestones[1] "Display" ends in week 13, after the jury in week 11.',
      'milestones[1].stage "display" is not a stage of this project (brief, research, mood, motif, develop, sampling, application, final), or use null.',
      'checklist_additions[0].stage "portfolio" is not a stage of this project (brief, research, mood, motif, develop, sampling, application, final).',
    ]);
  });

  it("asks for no milestones once the jury has passed", () => {
    const past = briefDecoderInput.parse({ ...input, jury_date: "2026-09-20" });
    expect(briefDecoder.check(card(), past, ctx)).toEqual(["The jury date has passed: return milestones as []."]);
  });

  it("flags a date the brief does not have", () => {
    const issues = briefDecoder.check(card({ dates_in_brief: [{ label: "Jury", as_written: "Jury: 18 December 2026", date: "2026-12-18" }] }), input, ctx);
    expect(issues).toEqual(['dates_in_brief[0].as_written "Jury: 18 December 2026" is not in the brief: copy it exactly.']);
    expect(briefDecoder.check(card({ dates_in_brief: [{ label: "Jury", as_written: "jury: [jury date]", date: null }] }), input, ctx)).toEqual([]);
  });

  it("asks for a repair when the decode is empty (patch 03; spike bd07 on flash-lite)", () => {
    const empty = card({ deliverables: [], constraints: [], questions_for_faculty: [], milestones: [], checklist_additions: [] });
    expect(isEmptyDecode(empty)).toBe(true);
    expect(briefDecoder.check(empty, input, ctx)).toEqual([
      "Every field is empty. List the brief's requirements, deliverables, constraints and questions for faculty, or say in unreadable why the brief could not be read.",
    ]);
    const past = briefDecoderInput.parse({ ...input, jury_date: "2026-09-20" });
    expect(briefDecoder.check(empty, past, ctx)).toEqual([
      "Every field is empty. The jury date has passed, so leave milestones [], but still list the brief's requirements, deliverables, constraints and questions for faculty, or say in unreadable why the brief could not be read.",
    ]);
  });

  it("accepts a decode that only says the brief could not be read, or that has one thing in it", () => {
    const unreadable = card({ deliverables: [], constraints: [], questions_for_faculty: [], milestones: [], checklist_additions: [], unreadable: "The second page is cut off." });
    expect(isEmptyDecode(unreadable)).toBe(false);
    expect(briefDecoder.check(unreadable, input, ctx)).toEqual([]);
    const oneQuestion = card({ deliverables: [], constraints: [], milestones: [], checklist_additions: [], questions_for_faculty: ["When is the jury?"] });
    expect(isEmptyDecode(oneQuestion)).toBe(false);
    expect(isEmptyDecode(card({ ...oneQuestion, questions_for_faculty: [], unreadable: "  " }))).toBe(true);
  });

  it("puts the mid review in its week", () => {
    const withMid = briefDecoderInput.parse({ ...input, mid_review_date: "2026-11-13" }); // week 6
    expect(briefDecoder.check(card(), withMid, ctx)).toEqual(["The mid review is in week 6, not week 7."]);
    const without = card({ milestones: card().milestones.filter((m) => m.task !== "Mid review") });
    expect(briefDecoder.check(without, withMid, ctx)).toEqual(['Add a "Mid review" milestone in week 6.']);
  });
});

describe("brief_decoder: finish", () => {
  it("turns week offsets into dates, ordered, ending on the jury", () => {
    const shuffled = card({ milestones: [...card().milestones].reverse() });
    const finished = briefDecoder.finish(shuffled, input, ctx);
    expect(finished.milestones.map((m) => [m.week_from, m.starts_on, m.ends_on])).toEqual([
      [1, "2026-10-02", "2026-10-16"],
      [3, "2026-10-17", "2026-10-23"],
      [4, "2026-10-24", "2026-11-13"],
      [7, "2026-11-14", "2026-11-20"],
      [8, "2026-11-21", "2026-12-11"],
      [11, "2026-12-12", "2026-12-18"],
    ]);
  });

  it("puts the mid review on the brief's date and the jury on its day, not on their weeks' last days (the checker's probe)", () => {
    const withMid = briefDecoderInput.parse({ ...input, mid_review_date: "2026-11-10" }); // week 6: 7 to 13 November
    const plan = card({
      milestones: [
        milestone(1, 2, "Cluster visit, craft study", "research"),
        milestone(6, 6, "Mid review"),
        milestone(6, 7, "Mid review and revisions"),
        milestone(10, 11, "Prepare for the jury", "final"),
        milestone(11, 11, "Final jury"),
      ],
    });
    expect(briefDecoder.check(plan, withMid, ctx)).toEqual([]);
    expect(briefDecoder.finish(plan, withMid, ctx).milestones.map((m) => [m.task, m.starts_on, m.ends_on])).toEqual([
      ["Cluster visit, craft study", "2026-10-02", "2026-10-16"],
      ["Mid review", "2026-11-10", "2026-11-10"],
      ["Mid review and revisions", "2026-11-10", "2026-11-20"],
      ["Prepare for the jury", "2026-12-05", "2026-12-18"],
      ["Final jury", "2026-12-18", "2026-12-18"],
    ]);
  });

  it("tells the jury itself from the work before it", () => {
    for (const task of ["Jury", "Final jury", "Jury presentation", "Jury: display and viva"]) expect(isJuryDay(task)).toBe(true);
    for (const task of ["Prepare for jury", "Sample book for the jury", "Mock jury", "Mid review", "Portfolio, sample book, display"]) {
      expect(isJuryDay(task)).toBe(false);
    }
  });

  it("overwrites any date the model wrote", () => {
    const wrote = card({ milestones: [{ ...milestone(1, 1, "Visit"), starts_on: "2030-01-01", ends_on: "2030-01-02" }] });
    expect(briefDecoder.finish(wrote, input, ctx).milestones[0]).toMatchObject({ starts_on: "2026-10-02", ends_on: "2026-10-09" });
  });

  it("leaves dates out without a jury date, and refuses to plan once it has passed", () => {
    const noJury = aditiContext({ project: { ...ctx.project!, juryDate: null } });
    expect(briefDecoder.finish(card(), input, noJury).milestones.every((m) => m.starts_on === null && m.ends_on === null)).toBe(true);
    const past = briefDecoderInput.parse({ ...input, jury_date: "2026-09-20" });
    const finished = briefDecoder.finish(card(), past, ctx);
    expect(finished.milestones).toEqual([]);
    expect(finished.deliverables).toHaveLength(3);
  });

  it("makes whatever is left safe: weeks clamped, swapped or dropped, unknown stages nulled or dropped", () => {
    const finished = briefDecoder.finish(
      card({
        milestones: [milestone(3, 2, "Mood", "mood"), milestone(10, 13, "Display", "display"), milestone(12, 14, "Late")],
        checklist_additions: [
          { stage: "develop", label: "6 developments" },
          { stage: "develop", label: "6 Developments." },
          { stage: "portfolio", label: "Portfolio" },
        ],
      }),
      input,
      ctx,
    );
    expect(finished.milestones.map((m) => [m.week_from, m.week_to, m.stage])).toEqual([
      [2, 3, "mood"],
      [10, 11, null],
    ]);
    expect(finished.checklist_additions).toEqual([{ stage: "develop", label: "6 developments" }]);
  });

  it("reads each date from the brief's own words, never the model's (the checker's probe: a wrong day)", () => {
    const brief = briefDecoderInput.parse({ ...input, brief: "Final jury on 18 December 2026. Submit 6 fabric developments, minimum. Mid review in March 2026." });
    const finished = briefDecoder.finish(
      card({
        dates_in_brief: [
          { label: "Final jury", as_written: "18 December 2026", date: "2026-03-01" },
          { label: "Mid review", as_written: "March 2026", date: "2026-03-01" },
        ],
      }),
      brief,
      ctx,
    );
    expect(finished.dates_in_brief).toEqual([
      { label: "Final jury", as_written: "18 December 2026", date: "2026-12-18" },
      // A month and a year is not a date: no day was written.
      { label: "Mid review", as_written: "March 2026", date: null },
    ]);
    expect(briefDecoder.check(card({ dates_in_brief: [{ label: "Final jury", as_written: "18 December 2026", date: "2026-03-01" }] }), brief, ctx)).toEqual([]);
  });

  it("reads dates as Indian briefs write them", () => {
    expect(datesWritten("Jury: 18/12/2026")).toEqual(["2026-12-18"]);
    expect(datesWritten("due 05.01.27, viva 3-2-2027")).toEqual(["2027-01-05", "2027-02-03"]);
    expect(datesWritten("Friday, 18th Dec. 2026")).toEqual(["2026-12-18"]);
    expect(datesWritten("on the 4th of November, 2026")).toEqual(["2026-11-04"]);
    expect(datesWritten("December 18, 2026")).toEqual(["2026-12-18"]);
    expect(datesWritten("2026-12-18")).toEqual(["2026-12-18"]);
    expect(datesWritten("जूरी 18 दिसंबर 2026")).toEqual(["2026-12-18"]);
    expect(datesWritten("ஜூரி 18 டிசம்பர் 2026")).toEqual(["2026-12-18"]);
    expect(datesWritten("31/02/2026, 2026, December, 12 marks, sem 2025-26")).toEqual([]);
    // Several dates: the model's pick only if it is one of them.
    expect(writtenDate("14 or 21 November 2026", "2026-11-21")).toBe("2026-11-21");
    expect(writtenDate("1 November 2026 to 5 November 2026", "2026-11-05")).toBe("2026-11-05");
    expect(writtenDate("1 November 2026 to 5 November 2026", "2026-11-09")).toBeNull();
  });

  it("keeps a date only when the brief wrote its year, and drops dates the brief does not have", () => {
    const brief = briefDecoderInput.parse({ ...input, brief: `${ADITI_BRIEF}\nDisplay plan due 14 November 2026. Jury in mid December.` });
    const finished = briefDecoder.finish(
      card({
        dates_in_brief: [
          { label: "Display plan", as_written: "14 November 2026", date: "2026-11-14" },
          { label: "Jury", as_written: "mid December", date: "2026-12-15" },
          { label: "Invented", as_written: "1 January 2027", date: "2027-01-01" },
        ],
      }),
      brief,
      ctx,
    );
    expect(finished.dates_in_brief).toEqual([
      { label: "Display plan", as_written: "14 November 2026", date: "2026-11-14" },
      { label: "Jury", as_written: "mid December", date: null },
    ]);
  });
});

describe("brief_decoder: invented counts", () => {
  it("leaves out a checklist item with a count the brief does not give, and keeps the brief's own", () => {
    expect(usesBriefNumbers("Produce six fabric developments, minimum", ADITI_BRIEF)).toBe(true);
    expect(usesBriefNumbers("Draft at least five motif concepts", ADITI_BRIEF)).toBe(false);
    expect(usesBriefNumbers("Record the craft process", ADITI_BRIEF)).toBe(true);
    const finished = briefDecoder.finish(
      card({
        checklist_additions: [
          { stage: "develop", label: "6 fabric developments" },
          { stage: "motif", label: "Draft at least five motif concepts" },
        ],
      }),
      input,
      ctx,
    );
    expect(finished.checklist_additions).toEqual([{ stage: "develop", label: "6 fabric developments" }]);
  });
});

describe("brief_decoder: summary", () => {
  it("writes the mockup's AI log line", () => {
    const finished = briefDecoder.finish(card(), input, ctx);
    expect(briefDecoder.summary(finished, input)).toBe("Brief decoded into 3 deliverables, 2 constraints, 6 milestones");
    expect(briefDecoder.summary(card({ deliverables: [card().deliverables[0]], constraints: [], milestones: [milestone(1, 1, "x")] }), input)).toBe(
      "Brief decoded into 1 deliverable, 0 constraints, 1 milestone",
    );
  });

  it("says when the brief could not be read", () => {
    expect(briefDecoder.summary(card({ deliverables: [], requirements: [], unreadable: "The photo is blurred." }), input)).toBe("Brief could not be read");
  });
});

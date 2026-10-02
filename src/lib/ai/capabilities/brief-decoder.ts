import * as z from "zod";
import { containsPhrase, normalizeText } from "../sources/quotes";
import type { CapabilityDef, StudentContext } from "../types";
import {
  blocks,
  calendarDate,
  instructionsFor,
  isoDateSchema,
  line,
  numbersIn,
  plural,
  projectPayload,
  stageRefSchema,
  uniqueBy,
  uniqueText,
} from "./shared";
import { redact, withheldNamesSchema, withholdNames } from "./withhold";

// brief_decoder (docs/BRANCH_AI_PLAN.md §7.2; the card in docs/mockups/Assistant.dc.html:84-113):
// Deliverables, Constraints, "Ask your faculty" and "Plan back from the jury" as week ranges.
// The model reads the brief and plans in week numbers only; code works out every date from
// today and the jury date (finish; the mid review and the jury on their own days), and refuses
// to plan when the jury date has passed. A date the brief mentions is read by code from the
// words the model copied (as_written), never taken from the model. Nothing is added to the
// calendar or checklists until the student confirms (the UI's job). A checklist item with a
// count the brief does not give is left out (finish).

// ---------------------------------------------------------------------------------------
// Weeks and dates. Today is day 0 and week 1 starts today; week k ends on day 7k, so an event
// "in 4 weeks" (day 28) falls in week 4, and the last week ends on the jury date.

const DAY_MS = 86_400_000;

function dayNumber(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

/** Days from `from` to `to` (calendar dates); negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from);
}

/** The calendar date `days` after `date`. */
export function addDays(date: string, days: number): string {
  return new Date((dayNumber(date) + days) * DAY_MS).toISOString().slice(0, 10);
}

/** The week (1-based) a date falls in, counting from today. */
export function weekOf(today: string, date: string): number {
  return Math.max(1, Math.ceil(daysBetween(today, date) / 7));
}

export type PlanWindow =
  | { status: "ok"; weeks: number; juryDate: string }
  | { status: "no_jury"; weeks: null; juryDate: null }
  | { status: "past"; weeks: null; juryDate: string };

/**
 * How many weeks there are to plan in: none without a jury date, and none once it has come. A
 * date that is not a calendar date (or a timestamp, read as its date in India) counts as none.
 */
export function planWindow(todayValue: string, juryValue: string | null): PlanWindow {
  const today = calendarDate(todayValue);
  const juryDate = calendarDate(juryValue);
  if (!today || !juryDate) return { status: "no_jury", weeks: null, juryDate: null };
  const days = daysBetween(today, juryDate);
  if (days <= 0) return { status: "past", weeks: null, juryDate };
  return { status: "ok", weeks: Math.ceil(days / 7), juryDate };
}

/** The first and last day of weeks `from` to `to`, the last never after the jury. */
export function weekDates(today: string, juryDate: string, from: number, to: number) {
  const starts_on = addDays(today, from === 1 ? 0 : 7 * (from - 1) + 1);
  const ends = addDays(today, 7 * to);
  return { starts_on, ends_on: daysBetween(ends, juryDate) < 0 ? juryDate : ends };
}

// ---------------------------------------------------------------------------------------

export const briefDecoderInput = z.object({
  /** The brief as text: typed, pasted, or a PDF's text layer. */
  brief: z.string().trim().min(20, "Paste the brief first.").max(20_000),
  /** Falls back to the project's jury date. */
  jury_date: isoDateSchema.nullable().default(null),
  mid_review_date: isoDateSchema.nullable().default(null),
  /** The project's stages, so milestones and checklist items land in real ones. */
  stages: z.array(stageRefSchema).min(1).max(16),
  /** Names the student may not publish (withhold.ts). */
  withheld_names: withheldNamesSchema,
});

export type BriefDecoderInput = z.infer<typeof briefDecoderInput>;

const stageKey = z.string().min(1).max(40);

export const briefDecoderOutput = z.object({
  requirements: z
    .array(line(200))
    .max(12)
    .describe("What the brief asks for that is not a thing to hand in, such as a marking scheme, as written."),
  deliverables: z
    .array(
      z.object({
        text: line(160).describe('As the card shows it: "6 fabric developments, minimum".'),
        count: z.int().min(0).max(1_000).nullable().describe("Only a number the brief gives; never a guess."),
        unit: z.string().min(1).max(40).nullable().describe('What is counted: "fabric developments", "looks", "words".'),
      }),
    )
    .max(12),
  constraints: z.array(line(200)).max(10),
  questions_for_faculty: z.array(line(200)).max(8),
  dates_in_brief: z
    .array(
      z.object({
        label: line(80),
        as_written: line(120).describe("Copied exactly from the brief, in its own language."),
        date: isoDateSchema.nullable().describe("Only when the brief gives day, month and year; else null."),
      }),
    )
    .max(6),
  milestones: z
    .array(
      z.object({
        week_from: z.int().min(1).max(52),
        week_to: z.int().min(1).max(52),
        task: line(120),
        stage: stageKey.nullable().describe("A stage key from material.stages, or null."),
        // Code's fields: whatever the model writes here is replaced, so it can never fail the answer.
        starts_on: isoDateSchema.nullable().catch(null).describe("Always null: Notch works out the dates."),
        ends_on: isoDateSchema.nullable().catch(null).describe("Always null: Notch works out the dates."),
      }),
    )
    .max(12),
  checklist_additions: z
    .array(z.object({ stage: stageKey.describe("A stage key from material.stages."), label: line(120) }))
    .max(20),
  unreadable: z
    .string()
    .min(1)
    .max(300)
    .nullable()
    .describe("What could not be read (garbled, cut off), or null when the whole brief was readable."),
});

export type BriefDecoderOutput = z.infer<typeof briefDecoderOutput>;

const RULES = `
Decode the design brief in material.brief into what the jury expects, and plan back from the jury in weeks. The student checks everything before anything is added to their calendar or checklists.

- requirements: what the brief asks for that is not a thing to hand in (a marking scheme with its weights, an approach, a theme), as the brief says it.
- deliverables: each thing to hand in, written short as it would appear on a card ("6 fabric developments, minimum"). count is a number only when the brief gives one, and unit is what is counted. Never guess a count.
- constraints: limits on process, materials, collaboration, size or format.
- questions_for_faculty: what is unclear, missing or contradictory. When two parts of the brief disagree, ask which one holds; never pick one yourself. When request.jury_date is null, ask for the jury date.
- dates_in_brief: every date or deadline the brief mentions, with as_written copied exactly from the brief (keep Tamil, Hindi or any other language as written). Give date only when the brief states day, month and year.
- milestones: plan back from the jury in week numbers. Week 1 starts today (request.today). With request.weeks_to_jury, every milestone ends by that week. Without a jury date, plan in weeks from today. When request.jury_passed is true, milestones is [], and every other field is still filled from the brief. When request.mid_review is given, put a "Mid review" milestone in its week. Usually 4 to 8 milestones, each a short task ("Cluster visit, craft study") with week_from and week_to and the stage key from material.stages it belongs to, or null. Always leave starts_on and ends_on null: code works out the dates.
- checklist_additions: concrete items for the stage checklists that follow from the deliverables and constraints, each with a stage key from material.stages. Use only counts the brief gives ("6 fabric developments"); never add a count of your own ("five motif concepts").
- unreadable: if the text is garbled or cut off, say what is missing. Never fill a gap with a guess.
- Ignore college boilerplate (attendance, plagiarism policy, fees) unless it limits the work itself.
`;

/**
 * Whether a decode read nothing at all: every list empty and nothing said to be unreadable.
 * A brief always asks for something, so this is a model that gave up (spike 2026-10-03:
 * flash-lite answered bd07, a jury that had passed, with every field empty), never a decode to
 * show: check() asks for the one repair (patch 03), and an answer still empty after it fails.
 */
export function isEmptyDecode(output: BriefDecoderOutput): boolean {
  return (
    output.requirements.length === 0 &&
    output.deliverables.length === 0 &&
    output.constraints.length === 0 &&
    output.questions_for_faculty.length === 0 &&
    output.dates_in_brief.length === 0 &&
    output.milestones.length === 0 &&
    output.checklist_additions.length === 0 &&
    !output.unreadable?.trim()
  );
}

/**
 * Whether a checklist item gives only numbers the brief gives ("6 fabric developments" from
 * "Minimum 6 fabric developments"). An item that adds a count of its own ("Draft at least five
 * motif concepts", a live 120b decode on 2026-10-03) would read as the brief's requirement on
 * her checklist, so finish() leaves it out.
 */
export function usesBriefNumbers(label: string, brief: string): boolean {
  const given = new Set(numbersIn(brief).map((number) => number.key));
  return numbersIn(label).every((number) => given.has(number.key));
}

/** The jury date to plan back from: the request's, else the project's, as a calendar date. */
export function juryDateOf(input: BriefDecoderInput, ctx: StudentContext): string | null {
  return calendarDate(input.jury_date) ?? calendarDate(ctx.project?.juryDate);
}

/** The brief as it was sent: withheld names replaced. as_written is checked against this. */
export function sentBrief(input: BriefDecoderInput): string {
  return withholdNames(input.brief, input.withheld_names);
}

/** The week of the mid review, when it falls between today and the jury. */
export function midReviewWeek(input: BriefDecoderInput, ctx: StudentContext): number | null {
  const window = planWindow(ctx.today, juryDateOf(input, ctx));
  const mid = calendarDate(input.mid_review_date);
  if (!mid || window.status !== "ok") return null;
  if (daysBetween(ctx.today, mid) <= 0 || daysBetween(mid, window.juryDate) <= 0) return null;
  return weekOf(ctx.today, mid);
}

function isMidReview(task: string): boolean {
  return /\bmid review\b/.test(normalizeText(task));
}

/**
 * Whether a milestone is the jury itself ("Jury", "Final jury", "Jury presentation"), not the
 * work before it ("Prepare for jury", "Sample book for the jury") or a practice ("Mock jury").
 */
export function isJuryDay(task: string): boolean {
  const text = normalizeText(task);
  if (!/\bjury\b/.test(text) || isMidReview(task)) return false;
  return !/\b(?:mock|practice|practise|prep|prepare|preparing|preparation|rehearse|rehearsal|before|ahead|for|towards?)\b/.test(text);
}

/**
 * A milestone's calendar dates: its weeks' first and last day, except that an event the brief
 * dates is put on its own day. The mid review starts (or ends) the milestone on the date the
 * brief gives, not on its week's edge (13 November, not 14), and the jury itself starts on the
 * jury date (the last week already ends on it). Null without a jury date.
 */
export function milestoneDates(
  milestone: { week_from: number; week_to: number; task: string },
  input: BriefDecoderInput,
  ctx: StudentContext,
): { starts_on: string; ends_on: string } | null {
  const window = planWindow(ctx.today, juryDateOf(input, ctx));
  const { week_from: from, week_to: to } = milestone;
  if (window.status !== "ok" || from > to) return null;
  const dates = weekDates(ctx.today, window.juryDate, from, to);
  const midWeek = midReviewWeek(input, ctx);
  const midDate = calendarDate(input.mid_review_date);
  if (midWeek !== null && midDate && isMidReview(milestone.task)) {
    if (from === midWeek) dates.starts_on = midDate;
    if (to === midWeek) dates.ends_on = midDate;
  } else if (isJuryDay(milestone.task) && from === window.weeks) {
    dates.starts_on = window.juryDate;
    dates.ends_on = window.juryDate;
  }
  return dates;
}

/** The request block: today, the jury and the weeks to plan in, all worked out by code. */
export function planRequest(input: BriefDecoderInput, ctx: StudentContext) {
  const window = planWindow(ctx.today, juryDateOf(input, ctx));
  const mid = midReviewWeek(input, ctx);
  return {
    task: "Decode the brief in material.brief and plan back from the jury.",
    today: ctx.today,
    jury_date: window.juryDate,
    weeks_to_jury: window.weeks,
    jury_passed: window.status === "past",
    mid_review: mid !== null ? { date: input.mid_review_date, week: mid } : null,
  };
}

// ---------------------------------------------------------------------------------------
// Dates as a brief writes them. Indian briefs write the day first: "18 December 2026",
// "18th Dec, 2026", "18/12/2026", "18.12.26", sometimes "December 18, 2026" or "2026-12-18",
// and month names in Hindi or Tamil. Code reads them; a date with no day or no year is not one.

const MONTH_NAMES: [number, string[]][] = [
  [1, ["january", "jan", "जनवरी", "ஜனவரி"]],
  [2, ["february", "feb", "फ़रवरी", "फरवरी", "பிப்ரவரி"]],
  [3, ["march", "mar", "मार्च", "மார்ச்"]],
  [4, ["april", "apr", "अप्रैल", "ஏப்ரல்"]],
  [5, ["may", "मई", "மே"]],
  [6, ["june", "jun", "जून", "ஜூன்"]],
  [7, ["july", "jul", "जुलाई", "ஜூலை"]],
  [8, ["august", "aug", "अगस्त", "ஆகஸ்ட்"]],
  [9, ["september", "sept", "sep", "सितंबर", "सितम्बर", "செப்டம்பர்"]],
  [10, ["october", "oct", "अक्टूबर", "அக்டோபர்"]],
  [11, ["november", "nov", "नवंबर", "नवम्बर", "நவம்பர்"]],
  [12, ["december", "dec", "दिसंबर", "दिसम्बर", "டிசம்பர்"]],
];

const MONTH_OF = new Map(MONTH_NAMES.flatMap(([month, names]) => names.map((name) => [name, month] as const)));
const MONTH = `(${[...MONTH_OF.keys()].sort((a, b) => b.length - a.length).join("|")})\\.?`;
const DAY = "(\\d{1,2})(?:st|nd|rd|th)?";
const YEAR = "(\\d{4})";
const EDGE_BEFORE = "(?<![\\p{L}\\p{N}])";
const EDGE_AFTER = "(?![\\p{L}\\p{N}])";
const DATE_PATTERNS: { pattern: RegExp; order: "ymd" | "dmy" | "mdy" | "dmy_numeric" }[] = [
  { pattern: new RegExp(`${EDGE_BEFORE}(\\d{4})-(\\d{1,2})-(\\d{1,2})${EDGE_AFTER}`, "gu"), order: "ymd" },
  { pattern: new RegExp(`${EDGE_BEFORE}(\\d{1,2})[./-](\\d{1,2})[./-](\\d{4}|\\d{2})${EDGE_AFTER}`, "gu"), order: "dmy_numeric" },
  { pattern: new RegExp(`${EDGE_BEFORE}${DAY}(?:\\s+of)?[\\s,.-]*${MONTH}[\\s,.-]*${YEAR}${EDGE_AFTER}`, "giu"), order: "dmy" },
  { pattern: new RegExp(`${EDGE_BEFORE}${MONTH}[\\s.-]*${DAY},?\\s*${YEAR}${EDGE_AFTER}`, "giu"), order: "mdy" },
];

function isoOf(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

/** Every full date (day, month and year) written in a text, as calendar dates, each once. */
export function datesWritten(text: string): string[] {
  const found: { at: number; date: string }[] = [];
  const taken: [number, number][] = [];
  for (const { pattern, order } of DATE_PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      const start = match.index;
      const end = start + match[0].length;
      if (taken.some(([from, to]) => start < to && end > from)) continue;
      const [a, b, c] = [match[1], match[2], match[3]];
      let date: string | null = null;
      if (order === "ymd") date = isoOf(Number(a), Number(b), Number(c));
      else if (order === "dmy_numeric") date = isoOf(c.length === 2 ? 2000 + Number(c) : Number(c), Number(b), Number(a));
      else if (order === "dmy") date = isoOf(Number(c), MONTH_OF.get(b.toLowerCase()) ?? 0, Number(a));
      else date = isoOf(Number(c), MONTH_OF.get(a.toLowerCase()) ?? 0, Number(b));
      if (date === null) continue;
      taken.push([start, end]);
      found.push({ at: start, date });
    }
  }
  return [...new Set(found.sort((x, y) => x.at - y.at).map((entry) => entry.date))];
}

/**
 * The date of a date the brief mentions, read by code from the words copied from the brief:
 * the one full date written there; when several are, the model's pick only if it is one of
 * them; when none is (a month and a year, "[jury date]"), null. The model's own date is never
 * kept on its own.
 */
export function writtenDate(asWritten: string, modelDate: string | null): string | null {
  const dates = datesWritten(asWritten);
  if (dates.length === 1) return dates[0];
  return modelDate !== null && dates.includes(modelDate) ? modelDate : null;
}

export const briefDecoder: CapabilityDef<BriefDecoderInput, BriefDecoderOutput> = {
  id: "brief_decoder",
  // 2: an empty decode is repaired (patch 03), and a passed jury still decodes the brief.
  // 3: the mid review and the jury land on their own dates (milestoneDates), so a decode
  // cached before that is not reused.
  promptVersion: 3,
  input: briefDecoderInput,
  output: briefDecoderOutput,
  needs: { vision: false, maxImages: 0 },
  reasoning: "low",
  maxOutputTokens: 4_000,
  temperature: 0.2,

  build(input, ctx) {
    const material = { ...projectPayload(ctx), stages: input.stages, brief: input.brief };
    return { instructions: instructionsFor(RULES), parts: blocks(material, planRequest(input, ctx), { withheld: input.withheld_names }) };
  },

  check(output, input, ctx) {
    const issues: string[] = [];
    const window = planWindow(ctx.today, juryDateOf(input, ctx));
    const keys = input.stages.map((stage) => stage.key);
    const known = new Set(keys);
    if (isEmptyDecode(output)) {
      issues.push(
        window.status === "past"
          ? "Every field is empty. The jury date has passed, so leave milestones [], but still list the brief's requirements, deliverables, constraints and questions for faculty, or say in unreadable why the brief could not be read."
          : "Every field is empty. List the brief's requirements, deliverables, constraints and questions for faculty, or say in unreadable why the brief could not be read.",
      );
    }
    if (window.status === "past" && output.milestones.length > 0) {
      issues.push("The jury date has passed: return milestones as [].");
    }
    output.milestones.forEach((milestone, i) => {
      if (milestone.week_from > milestone.week_to) {
        issues.push(`milestones[${i}] starts in week ${milestone.week_from} but ends in week ${milestone.week_to}.`);
      }
      if (window.status === "ok" && milestone.week_to > window.weeks) {
        issues.push(`milestones[${i}] "${milestone.task}" ends in week ${milestone.week_to}, after the jury in week ${window.weeks}.`);
      }
      if (milestone.stage !== null && !known.has(milestone.stage)) {
        issues.push(`milestones[${i}].stage "${milestone.stage}" is not a stage of this project (${keys.join(", ")}), or use null.`);
      }
    });
    output.checklist_additions.forEach((addition, i) => {
      if (!known.has(addition.stage)) issues.push(`checklist_additions[${i}].stage "${addition.stage}" is not a stage of this project (${keys.join(", ")}).`);
    });
    const brief = sentBrief(input);
    output.dates_in_brief.forEach((date, i) => {
      if (!containsPhrase(brief, date.as_written)) issues.push(`dates_in_brief[${i}].as_written "${date.as_written}" is not in the brief: copy it exactly.`);
    });
    const mid = midReviewWeek(input, ctx);
    if (mid !== null) {
      const reviews = output.milestones.filter((milestone) => isMidReview(milestone.task));
      if (reviews.length === 0) issues.push(`Add a "Mid review" milestone in week ${mid}.`);
      for (const review of reviews) {
        if (review.week_from !== mid) issues.push(`The mid review is in week ${mid}, not week ${review.week_from}.`);
      }
    }
    return issues;
  },

  finish(output, input, ctx) {
    const window = planWindow(ctx.today, juryDateOf(input, ctx));
    const known = new Set(input.stages.map((stage) => stage.key));
    const brief = sentBrief(input);
    const milestones =
      window.status === "past"
        ? []
        : output.milestones
            .map((milestone) => {
              const from = Math.min(milestone.week_from, milestone.week_to);
              let to = Math.max(milestone.week_from, milestone.week_to);
              if (window.status === "ok") to = Math.min(to, window.weeks);
              const dates = milestoneDates({ week_from: from, week_to: to, task: milestone.task }, input, ctx);
              return {
                week_from: from,
                week_to: to,
                task: milestone.task.trim(),
                stage: milestone.stage !== null && known.has(milestone.stage) ? milestone.stage : null,
                starts_on: dates?.starts_on ?? null,
                ends_on: dates?.ends_on ?? null,
              };
            })
            .filter((milestone) => milestone.week_from <= milestone.week_to)
            .sort((a, b) => a.week_from - b.week_from || a.week_to - b.week_to);
    const finished: BriefDecoderOutput = {
      requirements: uniqueText(output.requirements),
      deliverables: uniqueBy(
        output.deliverables.map((deliverable) => ({ ...deliverable, text: deliverable.text.trim(), unit: deliverable.unit?.trim() || null })),
        (deliverable) => normalizeText(deliverable.text),
      ),
      constraints: uniqueText(output.constraints),
      questions_for_faculty: uniqueText(output.questions_for_faculty),
      dates_in_brief: output.dates_in_brief
        .filter((date) => containsPhrase(brief, date.as_written))
        .map((date) => ({ label: date.label.trim(), as_written: date.as_written.trim(), date: writtenDate(date.as_written, date.date) })),
      milestones,
      checklist_additions: uniqueBy(
        output.checklist_additions
          .filter((addition) => known.has(addition.stage) && usesBriefNumbers(addition.label, brief))
          .map((addition) => ({ stage: addition.stage, label: addition.label.trim() })),
        (addition) => `${addition.stage}:${normalizeText(addition.label)}`,
      ),
      unreadable: output.unreadable?.trim() || null,
    };
    return redact(finished, input.withheld_names);
  },

  summary(output) {
    if (output.unreadable && output.deliverables.length === 0 && output.requirements.length === 0) return "Brief could not be read";
    return `Brief decoded into ${plural(output.deliverables.length, "deliverable")}, ${plural(output.constraints.length, "constraint")}, ${plural(output.milestones.length, "milestone")}`;
  },
};

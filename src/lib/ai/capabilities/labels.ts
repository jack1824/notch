// What the Assistant's screens need from the capabilities: the writing targets and tones, the
// practice jury's levels and how a feedback turn's AI log line starts. Plain values only, no
// zod, no prompts and no checks, so the drawer (src/components/studio/assistant) can import
// them without putting a capability's rules into the browser bundle. writing.ts and
// mock-jury.ts re-export them.

export const WRITING_TARGETS = {
  concept_note: { label: "Concept note", maxWords: 250 },
  design_statement: { label: "Design statement", maxWords: 150 },
  caption: { label: "Caption", maxWords: 60 },
  bio: { label: "Bio", maxWords: 80 },
  chapter_intro: { label: "Chapter intro", maxWords: 120 },
} as const;

export type WritingTarget = keyof typeof WRITING_TARGETS;

export const WRITING_TONES = ["plain", "warm", "formal"] as const;

export type WritingTone = (typeof WRITING_TONES)[number];

export const JURY_LEVELS = ["warm_up", "core", "hard"] as const;

export type JuryLevel = (typeof JURY_LEVELS)[number];

/** As the mockup labels them (MockJury.dc.html:49, "Question 4 of 10 | Core"). */
export const JURY_LEVEL_LABELS: Record<JuryLevel, string> = { warm_up: "Warm-up", core: "Core", hard: "Hard" };

/** How a feedback turn's AI log line starts: "Practice session, feedback on answer 4". */
export const FEEDBACK_SUMMARY = "Practice session, feedback on answer";

/**
 * Whether an AI log line is a practice turn's feedback rather than a session: the log and "How
 * AI was used" fold these into their session's line, and the route counts them per session.
 */
export function isFeedbackSummary(summary: string): boolean {
  return summary.startsWith(`${FEEDBACK_SUMMARY} `);
}

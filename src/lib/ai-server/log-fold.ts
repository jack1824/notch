import { isFeedbackSummary } from "../ai/capabilities/labels";

// One practice jury is one session in the AI log, however many answers got feedback (judge.md
// §3: a session counts once). Each feedback turn is still its own ai_actions row (logged, never
// counted); the log tab and "How AI was used" fold those rows into the session they follow:
// "Practice session, 10 questions, 4 answers with feedback". Pure and client-safe, like
// reply.ts.

export interface FoldableEntry {
  capability?: string;
  capabilityLabel: string;
  summary: string;
}

/**
 * The entries with practice feedback folded into the session line before it (newest-first or
 * oldest-first lists both work: a turn joins the nearest session above it in `order`). A turn
 * with no session in the list is left out.
 */
export function foldPractice<E extends FoldableEntry>(entries: readonly E[], order: "newest_first" | "oldest_first"): E[] {
  const list = order === "newest_first" ? [...entries].reverse() : [...entries];
  const out: { entry: E; turns: number }[] = [];
  let session: { entry: E; turns: number } | null = null;
  for (const entry of list) {
    if (isFeedbackSummary(entry.summary)) {
      if (session) session.turns += 1;
      continue;
    }
    const kept = { entry, turns: 0 };
    out.push(kept);
    session = entry.summary.startsWith("Practice session, ") ? kept : session;
  }
  const folded = out.map(({ entry, turns }) =>
    turns > 0 ? { ...entry, summary: `${entry.summary}, ${turns} ${turns === 1 ? "answer" : "answers"} with feedback` } : entry,
  );
  return order === "newest_first" ? folded.reverse() : folded;
}

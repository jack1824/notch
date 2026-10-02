import "server-only";

import { publicAiLog, type PublicAiLogGroup } from "../data/ai-log";
import { readTables } from "../store/db";
import { foldPractice } from "./log-fold";

// "How AI was used" on the public project page (docs/SCREENS.md §14; docs/BRANCH_AI_PLAN.md
// §7.3): the project's finished Assistant actions by stage, only for a published project whose
// student left "Show on my portfolio" on (publicAiLog decides; no outputs, ids or counts), with
// a practice jury's feedback turns folded into their session's line.

export async function getPublicAiLog(username: string, slug: string): Promise<PublicAiLogGroup[] | null> {
  const t = await readTables();
  const profile = t.profiles.find((candidate) => candidate.username === username);
  if (!profile) return null;
  const project = t.projects.find((candidate) => candidate.owner_id === profile.id && candidate.slug === slug && candidate.published_at !== null);
  if (!project) return null;
  const groups = publicAiLog(t, project);
  if (!groups) return null;
  const folded = groups.map((group) => ({ ...group, entries: foldPractice(group.entries, "oldest_first") })).filter((group) => group.entries.length > 0);
  return folded.length > 0 ? folded : null;
}

import { CAPABILITY_LABELS } from "../ai/capabilities";
import { STUDIO_TIME_ZONE } from "../dates";
import type { Tables } from "../store/tables";
import type { AiAction, AiActionCapability, DateString, Profile, Project, StageKey, UUID } from "../types";

// The AI log (docs/SCREENS.md §14; docs/BRANCH_AI_PLAN.md §7.3): the Workbench's "AI log" tab
// and "How AI was used" on the public project page, read from ai_actions. Pure builders over
// the tables. The public read keeps to what RLS's view will allow: capability, stage, summary
// and date, only for a published project with show_ai_log on; never output, input_hash,
// tokens or failed actions.

/** Sentence case, from the capabilities' one registry; "chore" is a small job such as palette suggestions. */
export function aiCapabilityLabel(capability: AiActionCapability): string {
  return capability === "chore" ? "Suggestions" : CAPABILITY_LABELS[capability];
}

const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: STUDIO_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

/** The Asia/Kolkata calendar date of a row: "2026-10-03". */
function dayOf(created: string): DateString {
  return DAY.format(new Date(created));
}

export interface AiLogRow {
  id: UUID;
  /** Asia/Kolkata date, for the mono date column. */
  date: DateString;
  capability: AiActionCapability;
  capabilityLabel: string;
  /** "Brief decoded" */
  summary: string;
  stage: StageKey | null;
  /** The stage's name in this project ("Research and craft study"); null without a stage. */
  stageLabel: string | null;
  /** The student added the result to their work. */
  applied: boolean;
}

export interface AiLogView {
  projectId: UUID;
  /** "Show on my portfolio" (projects.show_ai_log). */
  showOnPortfolio: boolean;
  /** Finished actions, newest first. */
  rows: AiLogRow[];
}

function stageLabels(t: Tables, projectId: UUID): Map<StageKey, string> {
  return new Map(t.project_stages.filter((stage) => stage.project_id === projectId).map((stage) => [stage.stage, stage.label]));
}

function finished(t: Tables, projectId: UUID): AiAction[] {
  return t.ai_actions
    .filter((row) => row.project_id === projectId && row.status === "ok" && !Number.isNaN(Date.parse(row.created_at)))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

/** The AI log tab of the student's own project; null when it is not theirs. */
export function aiLogView(t: Tables, owner: Profile, projectId: UUID): AiLogView | null {
  const project = t.projects.find((candidate) => candidate.id === projectId && candidate.owner_id === owner.id);
  if (!project) return null;
  const labels = stageLabels(t, project.id);
  return {
    projectId: project.id,
    showOnPortfolio: project.show_ai_log,
    rows: finished(t, project.id)
      .filter((row) => row.owner_id === owner.id)
      .map((row) => ({
        id: row.id,
        date: dayOf(row.created_at),
        capability: row.capability,
        capabilityLabel: aiCapabilityLabel(row.capability),
        summary: row.summary,
        stage: row.stage,
        stageLabel: row.stage ? (labels.get(row.stage) ?? null) : null,
        applied: row.applied_at !== null,
      })),
  };
}

/** One line of "How AI was used": no ids, outputs or counts. */
export interface PublicAiLogEntry {
  capabilityLabel: string;
  summary: string;
  date: DateString;
}

export interface PublicAiLogGroup {
  /** The stage's name, or null for actions outside a stage. */
  stageLabel: string | null;
  entries: PublicAiLogEntry[];
}

/**
 * "How AI was used" on the public project page: summaries grouped by stage, in the project's
 * stage order (actions outside a stage last), oldest first within a stage. null when the
 * project is not published, the student turned the log off, or nothing was logged.
 */
export function publicAiLog(t: Tables, project: Pick<Project, "id" | "owner_id" | "published_at" | "show_ai_log">): PublicAiLogGroup[] | null {
  if (project.published_at === null || !project.show_ai_log) return null;
  const rows = finished(t, project.id)
    .filter((row) => row.owner_id === project.owner_id)
    .reverse();
  if (rows.length === 0) return null;
  const stages = t.project_stages.filter((stage) => stage.project_id === project.id && stage.skipped_at === null).sort((a, b) => a.position - b.position);
  const groups: PublicAiLogGroup[] = [];
  const entry = (row: AiAction): PublicAiLogEntry => ({ capabilityLabel: aiCapabilityLabel(row.capability), summary: row.summary, date: dayOf(row.created_at) });
  for (const stage of stages) {
    const entries = rows.filter((row) => row.stage === stage.stage).map(entry);
    if (entries.length > 0) groups.push({ stageLabel: stage.label, entries });
  }
  const known = new Set(stages.map((stage) => stage.stage));
  const rest = rows.filter((row) => row.stage === null || !known.has(row.stage)).map(entry);
  if (rest.length > 0) groups.push({ stageLabel: null, entries: rest });
  return groups;
}

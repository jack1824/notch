import type { ResearchRun } from "../types";
import type { ResearchPlan, ResearchSnapshot, Resource, RunStatus, Scope, SourceReport, StoredOutcome } from "./types";
import { SCOPES } from "./types";

// A run as the drawer gets it back (the research judge report §5, the reconnect path): after a
// phone switches tabs the stream is gone, so the drawer asks GET /api/ai/research/[runId] for the
// stored run every 2 s until it is done. The run row keeps the shapes this module owns (plan,
// resources, sources_status, answer as a StoredOutcome); a row written by older code reads as
// empty parts rather than failing.

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function planOf(value: unknown): ResearchSnapshot["plan"] {
  if (!isObject(value)) return null;
  const plan = value as Partial<ResearchPlan>;
  if (typeof plan.restated !== "string" || !Array.isArray(plan.mustTerms)) return null;
  return {
    restated: plan.restated,
    topic: typeof plan.topic === "string" ? plan.topic : "",
    mustTerms: plan.mustTerms.filter((term): term is string => typeof term === "string"),
    expandTerms: Array.isArray(plan.expandTerms) ? plan.expandTerms.filter((term): term is string => typeof term === "string") : [],
    clarify: isObject(plan.clarify) ? (plan.clarify as ResearchPlan["clarify"]) : null,
    by: plan.by === "model" ? "model" : "code",
  };
}

function outcomeOf(value: unknown): StoredOutcome | null {
  if (!isObject(value)) return null;
  const outcome = value as Partial<StoredOutcome>;
  return {
    written: isObject(outcome.written) ? (outcome.written as StoredOutcome["written"]) : null,
    places: Array.isArray(outcome.places) ? outcome.places : [],
    yours: Array.isArray(outcome.yours) ? outcome.yours : [],
    skipped: typeof outcome.skipped === "string" ? outcome.skipped : null,
    notice: typeof outcome.notice === "string" ? outcome.notice : null,
    summary: typeof outcome.summary === "string" ? outcome.summary : "",
  };
}

export function snapshotOf(run: ResearchRun, stageLabel: string | null = null): ResearchSnapshot {
  return {
    runId: run.id,
    question: run.question,
    scope: (SCOPES as readonly string[]).includes(run.scope) ? (run.scope as Scope) : "all",
    projectId: run.project_id,
    stage: run.stage,
    stageLabel,
    status: run.status as RunStatus,
    plan: planOf(run.plan),
    resources: (Array.isArray(run.resources) ? run.resources : []).filter((resource): resource is Resource => isObject(resource) && typeof resource.id === "string"),
    sources: Array.isArray(run.sources_status) ? (run.sources_status as SourceReport[]) : [],
    outcome: outcomeOf(run.answer),
    counted: run.counted,
    createdAt: run.created_at,
  };
}

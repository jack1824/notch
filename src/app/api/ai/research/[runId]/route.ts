import { currentStudentUsername } from "@/lib/data/persona";
import { studentOf } from "@/lib/data/studio";
import { checkResearchOrigin } from "@/lib/research/origin";
import { snapshotOf } from "@/lib/research/runs";
import { saveRun, stopRun } from "@/lib/research/server";
import { readTables } from "@/lib/store/db";
import { EditError } from "@/lib/store/edits";
import { ownResearchRun } from "@/lib/store/edits-research";

// GET /api/ai/research/[runId]: the student's own run as stored (the reconnect path, judge §5):
// status, plan, cards, sources' statuses and the outcome. The drawer polls it every 2 s after a
// dropped stream until the run is done. DELETE stops the run (Stop): nothing is counted.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = { "content-type": "application/json", "cache-control": "no-store" };

async function session() {
  const [t, username] = await Promise.all([readTables(), currentStudentUsername()]);
  return { t, owner: studentOf(t, username) };
}

export async function GET(request: Request, ctx: { params: Promise<{ runId: string }> }): Promise<Response> {
  const refused = checkResearchOrigin(request);
  if (refused) return new Response(JSON.stringify({ error: refused }), { status: 403, headers: HEADERS });
  const { runId } = await ctx.params;
  const { t, owner } = await session();
  try {
    const run = ownResearchRun(t, owner, runId, new Date().toISOString());
    const stageLabel = run.project_id && run.stage ? (t.project_stages.find((row) => row.project_id === run.project_id && row.stage === run.stage)?.label ?? null) : null;
    return new Response(JSON.stringify(snapshotOf(run, stageLabel)), { headers: HEADERS });
  } catch (error) {
    if (error instanceof EditError) return new Response(JSON.stringify({ error: error.message }), { status: 404, headers: HEADERS });
    throw error;
  }
}

export async function DELETE(request: Request, ctx: { params: Promise<{ runId: string }> }): Promise<Response> {
  const refused = checkResearchOrigin(request);
  if (refused) return new Response(JSON.stringify({ error: refused }), { status: 403, headers: HEADERS });
  const { runId } = await ctx.params;
  const { t, owner } = await session();
  let run;
  try {
    run = ownResearchRun(t, owner, runId, new Date().toISOString());
  } catch (error) {
    if (error instanceof EditError) return new Response(JSON.stringify({ error: error.message }), { status: 404, headers: HEADERS });
    throw error;
  }
  const stopped = stopRun(owner.id, run.id);
  // A run left "running" here (another server, or a restart) is marked stopped all the same.
  if (!stopped && run.status === "running") await saveRun(owner.id, run.id, { status: "stopped", counted: false });
  return new Response(JSON.stringify({ ok: true }), { headers: HEADERS });
}

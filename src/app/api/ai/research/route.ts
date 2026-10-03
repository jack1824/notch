import { after } from "next/server";
import * as z from "zod";
import { currentStudentUsername } from "@/lib/data/persona";
import { studentOf } from "@/lib/data/studio";
import { checkResearchOrigin } from "@/lib/research/origin";
import { answerStoredRun, runResearch, type StoredPassage } from "@/lib/research/pipeline";
import { runRefusal } from "@/lib/research/limits";
import { snapshotOf } from "@/lib/research/runs";
import { BUSY } from "@/lib/ai-server/reply";
import { pipelineDeps, ResearchRequestError, runContextFor, runningRun, saveRun, trackRun } from "@/lib/research/server";
import { encodeEvent, PING_MS, SSE_PADDING, SSE_PING } from "@/lib/research/sse";
import { SCOPES, type ResearchEvent, type ResearchPlan } from "@/lib/research/types";
import { readTables } from "@/lib/store/db";
import { EditError } from "@/lib/store/edits";
import { ownResearchRun } from "@/lib/store/edits-research";

// POST /api/ai/research: one research run, streamed as server-sent events (the research judge
// report §5). The drawer posts the question with the project and stage it was opened from; the
// response is text/event-stream, read with fetch. Events: run, plan, source, resources, yours,
// reading, writing, answer, places, done (and error). With answerFor, it writes the answer for a
// run that ended with resources only ("Get the answer"), from its stored cards and passages.
//
// Stopping: a Stop (DELETE /api/ai/research/[runId]) aborts the run at any stage. A dropped
// connection (a phone switching apps) aborts it only before the answer call: once the answer
// is being written the run keeps going (after()), is stored, and the drawer gets it from
// GET /api/ai/research/[runId], the snapshot it polls every 2 s until the run is done.
// A second run while one is in flight is refused with the busy sentence (409), unless the
// drawer that started it asks a new question in its place (replaces).

export const runtime = "nodejs";
export const maxDuration = 120;

const RequestSchema = z.object({
  question: z.string().trim().min(3, "Ask a question first.").max(500),
  scope: z.enum(SCOPES).default("all"),
  projectId: z.string().trim().min(1).max(64).nullable().default(null),
  stage: z
    .string()
    .regex(/^[a-z0-9_]{1,40}$/)
    .nullable()
    .default(null),
  answerFor: z.string().trim().min(1).max(64).nullable().default(null),
  /** The run this tab is replacing with a new question (it moved on before that one finished). */
  replaces: z.string().trim().min(1).max(64).nullable().default(null),
});

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}

export async function POST(request: Request): Promise<Response> {
  const refused = checkResearchOrigin(request);
  if (refused) return json({ error: refused }, 403);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Ask a question first." }, 400);
  }
  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Ask a question first." }, 400);
  const input = parsed.data;

  const [t, username] = await Promise.all([readTables(), currentStudentUsername()]);
  const owner = studentOf(t, username);
  const now = Date.now();

  // One run at a time per student: another tab, or a second request, waits for this one.
  const running = runningRun(owner.id);
  if (running && running !== input.replaces) return json({ error: BUSY }, 409);

  // "Get the answer": the stored run's own cards and passages, no new search.
  let stored: Parameters<typeof answerStoredRun>[1] | null = null;
  let runId: string;
  if (input.answerFor) {
    let run;
    try {
      run = ownResearchRun(t, owner, input.answerFor, new Date(now).toISOString());
    } catch (error) {
      if (error instanceof EditError) return json({ error: error.message }, 404);
      throw error;
    }
    const snapshot = snapshotOf(run);
    if (!snapshot.plan || snapshot.outcome?.written) return json({ error: "That research already has its answer." }, 409);
    stored = {
      plan: run.plan as ResearchPlan,
      resources: snapshot.resources,
      passages: (Array.isArray(run.passages) ? run.passages : []) as StoredPassage[],
      places: snapshot.outcome?.places ?? [],
      yours: snapshot.outcome?.yours ?? [],
      reports: snapshot.sources,
    };
    runId = run.id;
    input.question = run.question;
    input.scope = snapshot.scope;
    input.projectId = run.project_id;
    input.stage = run.stage;
    await saveRun(owner.id, runId, { status: "running" });
  } else {
    const refusal = runRefusal(t, owner.id, now, process.env);
    if (refusal) return json({ error: refusal }, 429);
    try {
      const run = await saveRun(owner.id, crypto.randomUUID(), {
        question: input.question,
        scope: input.scope,
        project_id: input.projectId,
        stage: input.stage,
      });
      runId = run.id;
    } catch (error) {
      if (error instanceof EditError) return json({ error: error.message }, 400);
      throw error;
    }
  }

  let context;
  try {
    context = runContextFor(await readTables(), owner, { runId, question: input.question, scope: input.scope, projectId: input.projectId, stage: input.stage }, now);
  } catch (error) {
    if (error instanceof ResearchRequestError) return json({ error: error.message }, 400);
    throw error;
  }

  // One controller for the run: Stop aborts it; a dropped connection aborts it only before the answer call.
  const controller = new AbortController();
  let answering = false;
  const untrack = trackRun(owner.id, runId, controller);
  const onDisconnect = () => {
    if (!answering) controller.abort();
  };
  request.signal.addEventListener("abort", onDisconnect, { once: true });

  const encoder = new TextEncoder();
  let open = true;
  let ping: ReturnType<typeof setInterval> | null = null;
  let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;
  const send = (text: string) => {
    if (!open || !streamController) return;
    try {
      streamController.enqueue(encoder.encode(text));
    } catch {
      open = false;
    }
  };
  const emit = (event: ResearchEvent) => send(encodeEvent(event));
  const close = () => {
    if (ping) clearInterval(ping);
    if (!open) return;
    open = false;
    try {
      streamController?.close();
    } catch {
      // Already closed by the client.
    }
  };

  const deps = pipelineDeps(owner.id, runId, { onAnswerStart: () => (answering = true) });
  let work: Promise<unknown> = Promise.resolve();
  const stream = new ReadableStream<Uint8Array>({
    start(streamCtl) {
      streamController = streamCtl;
      send(SSE_PADDING);
      ping = setInterval(() => send(SSE_PING), PING_MS);
      work = (stored ? answerStoredRun(context, stored, deps, emit, controller.signal) : runResearch(context, deps, emit, controller.signal))
        .catch((error) => console.error("research route failed", error))
        .finally(() => {
          untrack();
          request.signal.removeEventListener("abort", onDisconnect);
          close();
        });
    },
    cancel() {
      open = false;
      if (ping) clearInterval(ping);
      if (!answering) controller.abort();
    },
  });
  // Keeps the run alive after the response ends, so an answer being written is stored.
  after(() => work);

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      "x-accel-buffering": "no",
      "x-content-type-options": "nosniff",
    },
  });
}

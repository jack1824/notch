import * as z from "zod";
import { mockJury, mockJuryFeedback } from "@/lib/ai/capabilities/mock-jury";
import { assistantScope, studentContext } from "@/lib/ai-server/context";
import { handleAssistant, prepared } from "@/lib/ai-server/handle";
import { feedbackInputFor, juryInputFor, practiceSession } from "@/lib/ai-server/inputs";

// The mock jury (docs/BRANCH_AI_PLAN.md §7.2, `mock_jury`; MockJury.dc.html; docs/SCREENS.md
// §27), two modes:
// - "questions": 8 to 12 questions from the student's own project, easiest first. One counted
//   action: a whole practice session counts once. Asking again the same day, with the project
//   unchanged, gives that session back from the cache (not counted again), so a reload resumes
//   it; fresh: true ("Start a new session") skips the cache and counts.
// - "feedback": short feedback on her typed answer to one question of that session, on the
//   fast model (AI_MODEL_FAST) and uncounted. The question comes from the stored session,
//   never from the browser; the session must be hers, on this project, recent, with turns
//   left (practiceSession in src/lib/ai-server/inputs.ts). Each turn is still logged.
// Shared checks, limits and logging: src/lib/ai-server/handle.ts.

export const maxDuration = 60;

const id = z.string().trim().min(1).max(100);

const body = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("questions"),
    projectId: id,
    stage: z.string().trim().min(1).max(40).nullable().default(null),
    count: z.int().min(8).max(12).default(10),
    request: z.string().max(500).nullable().default(null),
    /** "Start a new session": new questions, not today's session again from the cache. */
    fresh: z.boolean().default(false),
  }),
  z.object({
    mode: z.literal("feedback"),
    projectId: id,
    stage: z.string().trim().min(1).max(40).nullable().default(null),
    sessionId: id,
    question: z.int().min(0).max(11),
    answer: z.string().max(4_000),
  }),
]);

export async function POST(request: Request): Promise<Response> {
  return handleAssistant(request, {
    capability: "mock_jury",
    body,
    prepare({ t, owner, body, now }) {
      const scope = assistantScope(t, owner, body.projectId, body.stage);
      const ctx = studentContext(scope, now);
      if (body.mode === "questions") {
        return prepared(mockJury, juryInputFor(scope, { count: body.count, request: body.request }), ctx, { fresh: body.fresh });
      }
      const practice = practiceSession(scope, body.sessionId, now);
      return prepared(mockJuryFeedback, feedbackInputFor(scope, practice, body.question, body.answer), ctx, { slot: "fast", counts: false });
    },
  });
}

import * as z from "zod";
import { provocations } from "@/lib/ai/capabilities/provocations";
import { assistantScope, studentContext } from "@/lib/ai-server/context";
import { handleAssistant, prepared } from "@/lib/ai-server/handle";
import { provocationsInputFor } from "@/lib/ai-server/inputs";

// Provocations (docs/BRANCH_AI_PLAN.md §7.2, `provocations`), text mode: 5 to 8 questions,
// constraints, combinations and reversals that push the student's thinking in the stage she is
// in, grounded in her own notes, references and palette. Never designs. Shared checks, limits
// and logging: src/lib/ai-server/handle.ts.

export const maxDuration = 60;

const body = z.object({
  projectId: z.string().trim().min(1).max(100),
  stage: z.string().trim().min(1).max(40),
  focus: z.string().max(500).nullable().default(null),
});

export async function POST(request: Request): Promise<Response> {
  return handleAssistant(request, {
    capability: "provocations",
    body,
    prepare({ t, owner, body, now }) {
      const scope = assistantScope(t, owner, body.projectId, body.stage);
      return prepared(provocations, provocationsInputFor(scope, body.focus), studentContext(scope, now));
    },
  });
}

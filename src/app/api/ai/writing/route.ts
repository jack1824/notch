import * as z from "zod";
import { writing, WRITING_TARGETS, WRITING_TONES, type WritingTarget } from "@/lib/ai/capabilities/writing";
import { assistantScope, studentContext } from "@/lib/ai-server/context";
import { handleAssistant, prepared } from "@/lib/ai-server/handle";
import { writingInputFor } from "@/lib/ai-server/inputs";

// Writing help (docs/BRANCH_AI_PLAN.md §7.2, `writing`): a draft in the student's voice from
// her own notes, for her to edit; "Draft" until she does. The route reads the notes from the
// project (src/lib/ai-server/inputs.ts); the browser sends only what she chose. Shared checks,
// limits and logging: src/lib/ai-server/handle.ts.

export const maxDuration = 60;

const TARGETS = Object.keys(WRITING_TARGETS) as [WritingTarget, ...WritingTarget[]];

const body = z.object({
  projectId: z.string().trim().min(1).max(100),
  stage: z.string().trim().min(1).max(40).nullable().default(null),
  target: z.enum(TARGETS),
  tone: z.enum(WRITING_TONES).default("plain"),
  request: z.string().max(500).nullable().default(null),
});

export async function POST(request: Request): Promise<Response> {
  return handleAssistant(request, {
    capability: "writing",
    body,
    prepare({ t, owner, body, now }) {
      const scope = assistantScope(t, owner, body.projectId, body.stage);
      const input = writingInputFor(scope, { target: body.target, tone: body.tone, request: body.request });
      return prepared(writing, input, studentContext(scope, now));
    },
  });
}

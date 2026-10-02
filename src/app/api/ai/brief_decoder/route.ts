import * as z from "zod";
import { briefDecoder } from "@/lib/ai/capabilities/brief-decoder";
import { assistantScope, studentContext } from "@/lib/ai-server/context";
import { handleAssistant, prepared } from "@/lib/ai-server/handle";
import { briefInputFor } from "@/lib/ai-server/inputs";

// The brief decoder (docs/BRANCH_AI_PLAN.md §7.2, `brief_decoder`; Assistant.dc.html): the
// brief the student wrote or pasted in her Brief stage, decoded into deliverables,
// constraints, questions for faculty and a plan back from the project's jury date. Code works
// out every date; nothing reaches her calendar or checklists until she confirms
// (src/app/studio/assistant/actions.ts, applyBriefDecode). Shared checks, limits and logging:
// src/lib/ai-server/handle.ts.

export const maxDuration = 60;

const body = z.object({
  projectId: z.string().trim().min(1).max(100),
  stage: z.string().trim().min(1).max(40).nullable().default(null),
});

export async function POST(request: Request): Promise<Response> {
  return handleAssistant(request, {
    capability: "brief_decoder",
    body,
    prepare({ t, owner, body, now }) {
      const scope = assistantScope(t, owner, body.projectId, body.stage);
      return prepared(briefDecoder, briefInputFor(scope), studentContext(scope, now));
    },
  });
}

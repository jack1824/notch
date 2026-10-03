import * as z from "zod";
import { MAX_SKETCHES_READ, rangeCritic } from "@/lib/ai/capabilities/range-critic";
import { toolStageOf } from "@/lib/data/toolkit-common";
import { ownProject } from "@/lib/store/edits";
import { assistantScope, studentContext } from "@/lib/ai-server/context";
import { handleAssistant, prepared } from "@/lib/ai-server/handle";
import { withStudentPictures } from "@/lib/ai-server/pictures";
import { rangeCriticInputFor } from "@/lib/ai-server/tool-inputs";

// The Range Critic (docs/BRANCH_AI_PLAN.md §7.2, `range_critic`; RangePlanner.dc.html:62-73):
// observations about the project's range plan as saved, each with its area, the looks involved
// and a question for the student. It describes and never redraws. With a vision model
// configured it reads the plan's sketches too (the student's own files, read on the server,
// stripped of metadata; on Gemini); otherwise it reads the plan as text and counts the
// sketches. Logged against the stage that offers the Range Planner (or the one asked from).
// Shared checks, limits and logging: src/lib/ai-server/handle.ts.

export const maxDuration = 60;

const body = z.object({
  projectId: z.string().trim().min(1).max(100),
  stage: z.string().trim().min(1).max(40).nullable().default(null),
  request: z.string().max(500).nullable().default(null),
});

export async function POST(request: Request): Promise<Response> {
  return handleAssistant(request, {
    capability: "range_critic",
    body,
    async prepare({ t, owner, body, now, env }) {
      const project = ownProject(t, owner, body.projectId);
      const stage = body.stage ?? toolStageOf(t, project, "range_planner")?.key ?? null;
      const scope = assistantScope(t, owner, project.id, stage);
      const { input, pictureIds } = rangeCriticInputFor(scope, body.request);
      const ctx = await withStudentPictures(studentContext(scope, now), {
        t,
        owner,
        env,
        capability: "range_critic",
        itemIds: pictureIds,
        max: MAX_SKETCHES_READ,
      });
      return prepared(rangeCritic, input, ctx);
    },
  });
}

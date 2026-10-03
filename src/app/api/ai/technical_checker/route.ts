import * as z from "zod";
import { CHECK_SUBJECTS, MAX_CHECK_PICTURES, technicalChecker, type CheckSubject } from "@/lib/ai/capabilities/technical-checker";
import { toolStageOf } from "@/lib/data/toolkit-common";
import { ownProject } from "@/lib/store/edits";
import { assistantScope, studentContext } from "@/lib/ai-server/context";
import { handleAssistant, prepared } from "@/lib/ai-server/handle";
import { withStudentPictures } from "@/lib/ai-server/pictures";
import { technicalCheckInputFor } from "@/lib/ai-server/tool-inputs";

// The technical checker (docs/BRANCH_AI_PLAN.md §7.2, `technical_checker`): Notch's own checks
// run first, on the tech pack (missing fields, grading, the bill of materials, callouts, and
// each fitting measured against the spec: src/lib/ai-server/tech-pack-rules.ts) or on a
// Repeat Maker repeat (its saved print check); the Assistant explains each result in plain
// words and adds what the rules missed. Every rule result keeps the severity code gave it.
// With a vision model configured it reads the student's own flats or tile too (on Gemini).
// Logged against the stage it was asked from, else the stage that offers the tech pack.
// Shared checks, limits and logging: src/lib/ai-server/handle.ts.

export const maxDuration = 60;

const SUBJECTS = Object.keys(CHECK_SUBJECTS) as [CheckSubject, ...CheckSubject[]];
const id = z.string().trim().min(1).max(100);

const body = z.object({
  projectId: id,
  stage: z.string().trim().min(1).max(40).nullable().default(null),
  subject: z.enum(SUBJECTS).nullable().default(null),
  lookNo: z.int().min(1).max(60).nullable().default(null),
  repeatId: id.nullable().default(null),
});

export async function POST(request: Request): Promise<Response> {
  return handleAssistant(request, {
    capability: "technical_checker",
    body,
    async prepare({ t, owner, body, now, env }) {
      const project = ownProject(t, owner, body.projectId);
      const stage = body.stage ?? toolStageOf(t, project, "tech_pack")?.key ?? null;
      const scope = assistantScope(t, owner, project.id, stage);
      // Asked from the stage that makes repeats, without a subject: its repeat (or, with none
      // yet, its tech pack when it has one; else what to save first is the repeat).
      const repeatStage = stage !== null && toolStageOf(t, project, "repeat_maker")?.key === stage;
      const hasRepeat = t.repeats.some((repeat) => repeat.project_id === project.id && repeat.owner_id === owner.id && (repeat.preflight?.length ?? 0) > 0);
      const hasPack = t.tech_packs.some((pack) => pack.project_id === project.id);
      const subject = body.subject ?? (repeatStage && (hasRepeat || !hasPack) ? "repeat" : null);
      const { input, pictureIds } = technicalCheckInputFor(scope, { subject, lookNo: body.lookNo, repeatId: body.repeatId });
      const ctx = await withStudentPictures(studentContext(scope, now), {
        t,
        owner,
        env,
        capability: "technical_checker",
        itemIds: pictureIds,
        max: MAX_CHECK_PICTURES,
      });
      return prepared(technicalChecker, input, ctx);
    },
  });
}

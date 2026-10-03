import * as z from "zod";
import { paletteSuggestions } from "@/lib/ai/capabilities/palette-suggestions";
import { toolStageOf } from "@/lib/data/toolkit-common";
import { ownProject } from "@/lib/store/edits";
import { assistantScope, studentContext } from "@/lib/ai-server/context";
import { handleAssistant, prepared } from "@/lib/ai-server/handle";
import { paletteSuggestionsInputFor } from "@/lib/ai-server/tool-inputs";

// "Suggest palettes from my references" in Colorway Studio (docs/BRANCH_AI_PLAN.md §4.2, an AI
// chore; docs/mockups/Colorways.dc.html:42-44): palettes only, from the colors of the
// student's own references, each color named again by Notch. Logged in ai_actions as a chore
// against the stage that offers Colorway Studio, and counted like any action. The browser
// sends only the print's colors as hexes (so palettes keep its light and dark balance); the
// references come from the store. Shared checks, limits and logging: src/lib/ai-server/handle.ts.

export const maxDuration = 60;

const body = z.object({
  projectId: z.string().trim().min(1).max(100),
  printColors: z
    .array(z.object({ hex: z.string().regex(/^#[0-9a-fA-F]{6}$/) }))
    .max(16)
    .default([]),
  request: z.string().max(500).nullable().default(null),
});

export async function POST(request: Request): Promise<Response> {
  return handleAssistant(request, {
    capability: "palette_suggestions",
    body,
    prepare({ t, owner, body, now }) {
      const project = ownProject(t, owner, body.projectId);
      const stage = toolStageOf(t, project, "colorway_studio")?.key ?? null;
      const scope = assistantScope(t, owner, project.id, stage);
      const input = paletteSuggestionsInputFor(scope, { printColors: body.printColors, request: body.request });
      return prepared(paletteSuggestions, input, studentContext(scope, now));
    },
  });
}

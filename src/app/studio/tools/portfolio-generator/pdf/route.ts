import type { NextRequest } from "next/server";
import { getProjectPdf } from "@/lib/data/pdf";

// What the generator's "Export PDF" draws (docs/SCREENS.md §8): the signed-in student's own
// project, published or not, with its chapters, as JSON. The PDF itself is drawn in the
// browser (src/components/studio/pdf/exportPdf.ts says why). Another student's project, or
// one that is not there, is a 404 either way.
//
// GET /studio/tools/portfolio-generator/pdf?project=<project id>

export async function GET(request: NextRequest) {
  const projectId = request.nextUrl.searchParams.get("project");
  const view = projectId ? await getProjectPdf(projectId) : null;
  if (!view) return Response.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  return Response.json(view, { headers: { "Cache-Control": "no-store" } });
}

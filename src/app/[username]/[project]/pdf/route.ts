import { getPublicProjectPdf } from "@/lib/data/pdf";

// What a visitor's "Download PDF" on a published project page draws (docs/plans/round3/m7.md,
// A8): the project in its saved template, from what the public page shows, as JSON. The PDF
// itself is drawn in the visitor's browser (src/components/studio/pdf/exportPdf.ts says why).
// Published projects only, and no picture credits; anything else is a 404.
//
// GET /<username>/<project slug>/pdf

export async function GET(_request: Request, ctx: RouteContext<"/[username]/[project]/pdf">) {
  const { username, project } = await ctx.params;
  const view = await getPublicProjectPdf(username, project);
  if (!view) return Response.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  return Response.json(view, { headers: { "Cache-Control": "no-store" } });
}

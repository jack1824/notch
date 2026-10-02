import { getTechPackPdf } from "@/lib/data/pdf";

// What the tech pack builder's "Export tech pack PDF" draws (docs/SCREENS.md §10): the
// signed-in student's project (title, slug for the file name, garment) and its tech pack as
// saved, as JSON. The builder draws the PDF in the browser from the pack on screen, which
// may hold edits the autosave has not sent yet (src/components/studio/pdf/exportPdf.ts).
// Another student's project, or one that is not there, is a 404 either way.
//
// GET /studio/tools/tech-pack/<project id>/pdf

export async function GET(_request: Request, ctx: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await ctx.params;
  const view = await getTechPackPdf(projectId);
  if (!view) return Response.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  return Response.json(view, { headers: { "Cache-Control": "no-store" } });
}

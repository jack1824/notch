import type { ProjectPdfView } from "@/lib/data/pdf";
import { prepareImages } from "@/lib/pdf/images";
import { imageRequests, projectPdfName, projectPdfNote } from "@/lib/pdf/layout";
import { templateById } from "@/lib/templates";
import type { TemplateId, UUID } from "@/lib/types";
import type { PdfFile } from "@/components/studio/pdf/exportPdf";

// The project PDF a public page offers (docs/plans/round3/m7.md, A8): the same document the
// portfolio generator exports (src/lib/pdf), drawn in the visitor's browser for the same
// reasons (src/components/studio/pdf/exportPdf.ts). A published page reads its public JSON
// (/<username>/<slug>/pdf: published only, no picture credits) and wears the project's saved
// template; the owner's preview of a page reads the generator's owner-checked JSON, so an
// unpublished project downloads too. react-pdf loads on the press, never with the page.

/** Where a page's PDF comes from: the public page's data, or the owner's own project. */
export type PdfSource =
  | { kind: "published"; username: string; slug: string }
  | { kind: "owner"; projectId: UUID; template: TemplateId };

function sourceUrl(source: PdfSource): string {
  return source.kind === "published"
    ? `/${encodeURIComponent(source.username)}/${encodeURIComponent(source.slug)}/pdf`
    : `/studio/tools/portfolio-generator/pdf?project=${encodeURIComponent(source.projectId)}`;
}

export async function exportPagePdf(source: PdfSource): Promise<PdfFile> {
  const url = sourceUrl(source);
  const [view, renderer] = await Promise.all([
    fetch(url, { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error(`${url} answered ${response.status}`);
      return (await response.json()) as ProjectPdfView;
    }),
    import("@/lib/pdf/render"),
  ]);
  const templateId = source.kind === "owner" ? source.template : view.project.template;
  const { images, missing } = await prepareImages(imageRequests(view, templateById(templateId)));
  const blob = await renderer.renderProjectPdf(view, templateId, images, renderer.fontBase(window.location.origin));
  return { blob, fileName: projectPdfName(view.project.slug), note: projectPdfNote(view.chapters.length, missing) };
}

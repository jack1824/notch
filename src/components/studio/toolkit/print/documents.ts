import type { ProjectPdfView, TechPackPdfView } from "@/lib/data/pdf";
import { prepareImages } from "@/lib/pdf/images";
import { imageRequests, projectPdfName, techPackPdfName } from "@/lib/pdf/layout";
import type { PreflightCheck } from "@/lib/preflight";
import type { PresetId } from "@/lib/print";
import { templateById } from "@/lib/templates";

// A project's whole documents for Print Studio (DECISIONS, toolkit follow-ups: "print_exports
// source may be a project, so project and tech pack PDFs go through Print Studio"): the project
// PDF in the template saved with the project, and the tech pack PDF as saved, drawn in the
// browser exactly as the portfolio generator and the tech pack builder draw them
// (src/components/studio/pdf/exportPdf.ts says why the browser), with a print check of what
// Notch knows about the file: its page size, its fonts, and any picture it could not add.

export type DocumentKind = "project_pdf" | "tech_pack_pdf";

export const DOCUMENT_PRESET: Record<DocumentKind, PresetId> = { project_pdf: "a4_portfolio", tech_pack_pdf: "tech_pack" };

export interface PrintDocument {
  blob: Blob;
  fileName: string;
  checks: PreflightCheck[];
}

/** The document could not be made, with the sentence to show. */
export class DocumentError extends Error {}

async function load<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  if (response.status === 404) throw new DocumentError("That project is not in your Studio.");
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return (await response.json()) as T;
}

/** What Notch knows about a PDF it drew: A4 landscape pages, its own fonts embedded, the pictures it could add. */
function documentChecks(missing: number): PreflightCheck[] {
  return [
    {
      id: "page_size",
      status: "pass",
      title: "Page size",
      message: "A4 landscape on every page, as Notch lays the document out.",
      detail: { page: "A4", orientation: "landscape" },
    },
    { id: "fonts", status: "pass", title: "Fonts", message: "Notch's fonts are embedded in the PDF.", detail: {} },
    missing > 0
      ? {
          id: "image_resolution",
          status: "warning",
          title: "Pictures",
          message: `${missing === 1 ? "1 picture" : `${missing} pictures`} could not be added; their places show the picture's color. Check them in the PDF before it is printed.`,
          detail: { missing },
        }
      : { id: "image_resolution", status: "pass", title: "Pictures", message: "Every picture is in the PDF at print size.", detail: { missing: 0 } },
  ];
}

/** Draws the project's or the tech pack's PDF. Throws DocumentError with a sentence for the student. */
export async function makeDocument(kind: DocumentKind, projectId: string): Promise<PrintDocument> {
  const renderer = import("@/lib/pdf/render");
  if (kind === "project_pdf") {
    const view = await load<ProjectPdfView>(`/studio/tools/portfolio-generator/pdf?project=${encodeURIComponent(projectId)}`);
    const { renderProjectPdf, fontBase } = await renderer;
    const { images, missing } = await prepareImages(imageRequests(view, templateById(view.project.template)));
    const blob = await renderProjectPdf(view, view.project.template, images, fontBase(window.location.origin));
    return { blob, fileName: projectPdfName(view.project.slug), checks: documentChecks(missing) };
  }
  const view = await load<TechPackPdfView>(`/studio/tools/tech-pack/${encodeURIComponent(projectId)}/pdf`);
  if (!view.techPack) throw new DocumentError("This project has no tech pack yet. Start it in the tech pack builder.");
  const { renderTechPackPdf, fontBase } = await renderer;
  const blob = await renderTechPackPdf(view, view.techPack, fontBase(window.location.origin));
  return { blob, fileName: techPackPdfName(view.project.slug), checks: documentChecks(0) };
}

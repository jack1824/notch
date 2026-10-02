import type { ProjectPdfView, TechPackPdfView } from "@/lib/data/pdf";
import { prepareImages } from "@/lib/pdf/images";
import { imageRequests, projectPdfName, projectPdfNote, techPackPdfName } from "@/lib/pdf/layout";
import { templateById } from "@/lib/templates";
import type { TechPack, TemplateId, UUID } from "@/lib/types";

// The two PDF exports (docs/BUILD_PLAN.md M7): the project from the portfolio generator and
// the tech pack from its builder, both drawn with @react-pdf/renderer in the browser.
//
// Why the browser and not a route handler: react-pdf embeds only JPEG and PNG, byte for byte.
// The Studio stores WebP, GIF and AVIF too (a saved Pinterest pin is often WebP), phone photos
// arrive at full size with their rotation in EXIF, and cutouts are transparent PNGs. The
// browser decodes every one of those, turns it upright and scales it to print size on a
// canvas (src/lib/pdf/images.ts); on the server that needs an image library the project does
// not have. So the server keeps what only it should do, the owner check and the reading of
// the store (the JSON routes beside each tool), and the browser draws. react-pdf and the
// documents load with a dynamic import on the click, so no page's first load carries them.

export interface PdfFile {
  blob: Blob;
  fileName: string;
  /** What the student should know about the file, said under "Downloaded": pictures left out, an empty project. */
  note?: string;
}

async function load<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return (await response.json()) as T;
}

/** The project's PDF in the template on screen (which may not be saved yet). */
export async function exportProjectPdf(projectId: UUID, templateId: TemplateId): Promise<PdfFile> {
  const [view, renderer] = await Promise.all([
    load<ProjectPdfView>(`/studio/tools/portfolio-generator/pdf?project=${encodeURIComponent(projectId)}`),
    import("@/lib/pdf/render"),
  ]);
  const { images, missing } = await prepareImages(imageRequests(view, templateById(templateId)));
  const blob = await renderer.renderProjectPdf(view, templateId, images, renderer.fontBase(window.location.origin));
  return { blob, fileName: projectPdfName(view.project.slug), note: projectPdfNote(view.chapters.length, missing) };
}

/**
 * The tech pack's PDF from the pack on screen: the builder's own copy, which may hold edits
 * the autosave has not sent yet, so the PDF always matches what the student sees.
 */
export async function exportTechPackPdf(projectId: UUID, pack: TechPack): Promise<PdfFile> {
  const [view, renderer] = await Promise.all([
    load<TechPackPdfView>(`/studio/tools/tech-pack/${encodeURIComponent(projectId)}/pdf`),
    import("@/lib/pdf/render"),
  ]);
  const blob = await renderer.renderTechPackPdf(view, pack, renderer.fontBase(window.location.origin));
  return { blob, fileName: techPackPdfName(view.project.slug) };
}

/** Saves the file through the browser's own download. */
export function downloadPdf(file: PdfFile): void {
  const url = URL.createObjectURL(file.blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.fileName;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  // Long enough for the download to start; the blob is freed after.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

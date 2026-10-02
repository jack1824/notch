import { Font, pdf } from "@react-pdf/renderer";
import type { ProjectPdfView, TechPackPdfView } from "../data/pdf";
import { templateById, type TemplateFont } from "../templates";
import type { TechPack, TemplateId } from "../types";
import { registerPdfFonts } from "./fonts";
import { estimateMeasure, type Measure } from "./layout";
import { ProjectDocument, type PdfImageSource } from "./ProjectDocument";
import { TechPackDocument } from "./TechPackDocument";
import { PDF_FONTS } from "./theme";

// The PDF renderer's entry point. Only src/components/studio/pdf/exportPdf.ts loads it, with
// a dynamic import when a student asks for a PDF, so react-pdf (layout engine, font parser,
// PDF writer) never weighs on a page's first load.

/** Where the browser finds the font files (public/fonts/pdf). */
export function fontBase(origin: string): string {
  return `${origin}/fonts/pdf/`;
}

const FACE: Record<TemplateFont | "sans", { family: string; weight: number }> = {
  serif: { family: PDF_FONTS.serif, weight: 400 },
  bodoni: { family: PDF_FONTS.bodoni, weight: 500 },
  space: { family: PDF_FONTS.space, weight: 700 },
  mono: { family: PDF_FONTS.mono, weight: 400 },
  sans: { family: PDF_FONTS.sans, weight: 400 },
};

/** The fontkit font react-pdf loaded for a face (FontSource.data), as far as measuring needs it. */
interface LoadedFont {
  unitsPerEm: number;
  layout(text: string): { advanceWidth: number };
}

/**
 * Text widths from the faces themselves (kerning included), for what is fitted to a box: the
 * cover's title and paragraph, the tech pack's look name. Loads the faces `fonts` names
 * (react-pdf would load them for the document anyway); a face that does not load is measured
 * by the estimate.
 */
export async function fontMeasure(fonts: readonly (TemplateFont | "sans")[]): Promise<Measure> {
  const loaded = new Map<TemplateFont | "sans", LoadedFont>();
  await Promise.all(
    fonts.map(async (font) => {
      const descriptor = { fontFamily: FACE[font].family, fontWeight: FACE[font].weight };
      try {
        await Font.load(descriptor);
        const data = Font.getFont(descriptor)?.data as LoadedFont | null | undefined;
        if (data && typeof data.layout === "function") loaded.set(font, data);
      } catch {
        // Measured by the estimate.
      }
    }),
  );
  return (text, font, size) => {
    const data = loaded.get(font);
    return data ? (data.layout(text).advanceWidth / data.unitsPerEm) * size : estimateMeasure(text, font, size);
  };
}

/** The project PDF in a template, with the prepared images by src. */
export async function renderProjectPdf(
  view: ProjectPdfView,
  templateId: TemplateId,
  images: ReadonlyMap<string, PdfImageSource>,
  fonts: string,
): Promise<Blob> {
  registerPdfFonts(fonts);
  const template = templateById(templateId);
  const measure = await fontMeasure([template.font, "sans"]);
  return pdf(<ProjectDocument view={view} template={template} images={images} measure={measure} />).toBlob();
}

/** The tech pack PDF of `pack` (the builder's, which may be newer than the saved one). */
export async function renderTechPackPdf(view: TechPackPdfView, pack: TechPack, fonts: string): Promise<Blob> {
  registerPdfFonts(fonts);
  const measure = await fontMeasure(["serif"]);
  return pdf(<TechPackDocument project={view.project} owner={view.owner} pack={pack} measure={measure} />).toBlob();
}

import { pdf } from "@react-pdf/renderer";
import { fallbackFamilies, pdfFaces, printable } from "@/lib/pdf/faces";
import { registerPdfFonts } from "@/lib/pdf/fonts";
import { prepareImages } from "@/lib/pdf/images";
import { pixelsNeeded, type SheetLayout } from "./paper-layout";
import { SheetDocument } from "./SheetDocument";

// Makes a paper print's PDF in the browser (the same reasons as the project PDF,
// src/components/studio/pdf/exportPdf.ts: react-pdf embeds JPEG and PNG only, and the
// browser can decode and scale every picture the Studio stores). The picture is prepared at
// the size it prints at 300 DPI, never more than it has (pixelsNeeded), as a JPEG on white;
// the fonts come from the PDFs' own files. The print check never rates more detail than the
// file holds. Loaded with a dynamic import when the student exports.

export interface SheetPdfInput {
  layout: SheetLayout;
  picture: { src: string; widthPx: number; heightPx: number } | null;
  title: string;
  caption: string;
  palette: { name: string; hex: string }[];
  documentTitle: string;
  author: string;
}

export interface SheetPdf {
  blob: Blob;
  /** True when the picture could not be prepared (the PDF has its box empty). */
  missingPicture: boolean;
}

export async function makeSheetPdf(input: SheetPdfInput): Promise<SheetPdf> {
  // The PDFs' font files (public/fonts/pdf), as src/lib/pdf/render.tsx's fontBase gives them;
  // that module is not imported here, so the project PDF's documents stay out of this file.
  registerPdfFonts(`${window.location.origin}/fonts/pdf/`);
  let picture: Blob | null = null;
  let missingPicture = false;
  if (input.picture && input.layout.imageRect) {
    const edge = pixelsNeeded(input.layout.imageRect, { widthPx: input.picture.widthPx, heightPx: input.picture.heightPx });
    const prepared = await prepareImages([
      { src: input.picture.src, fill: "#FFFFFF", width: input.picture.widthPx, height: input.picture.heightPx, edge },
    ]);
    picture = prepared.images.get(input.picture.src) ?? null;
    missingPicture = picture === null;
  }
  const title = printable(input.title);
  const caption = printable(input.caption);
  const palette = input.palette.map((color) => ({ name: printable(color.name), hex: color.hex }));
  const faces = pdfFaces(fallbackFamilies(`${title} ${caption} ${palette.map((color) => color.name).join(" ")}`));
  const blob = await pdf(
    <SheetDocument
      layout={input.layout}
      picture={picture}
      pictureFill="#FFFFFF"
      title={title}
      caption={caption}
      palette={palette}
      faces={faces}
      documentTitle={printable(input.documentTitle)}
      author={printable(input.author)}
    />,
  ).toBlob();
  return { blob, missingPicture };
}

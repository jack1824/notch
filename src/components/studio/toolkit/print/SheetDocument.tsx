import { Document, Image, Page, Text, View } from "@react-pdf/renderer";
import { Fragment } from "react";
import { pdfFaces, type PdfFaces } from "@/lib/pdf/faces";
import type { BoxMm, SheetLayout } from "./paper-layout";
import { mmToPt } from "./paper-layout";

// A paper print as a PDF (docs/BRANCH_AI_PLAN.md §6.2 presets): the sheet laid out by
// ./paper-layout.ts, one page at its size with bleed, the picture cropped or fitted as the
// layout says, and the board's title, label and palette, the colorway sheet's colors with
// their names and hex, or the caption line. react-pdf embeds every face it draws (the fonts
// check's "Embedded in the PDF"), from the PDFs' own files (src/lib/pdf/fonts.ts); text goes
// through printable() first in the caller. Only ./sheet-pdf.tsx renders it, loaded when a
// student exports, so react-pdf never weighs on the page.

export interface SheetDocumentProps {
  layout: SheetLayout;
  /** The prepared picture (a JPEG at the print's resolution), or null for none. */
  picture: Blob | null;
  /** The color behind the picture, where it has none. */
  pictureFill: string;
  title: string;
  caption: string;
  palette: { name: string; hex: string }[];
  /** The face stacks for the text (pdfFaces with the fallbacks the text needs). */
  faces?: PdfFaces;
  /** The document's title in its properties. */
  documentTitle: string;
  author: string;
}

function at(box: BoxMm) {
  return {
    position: "absolute" as const,
    left: mmToPt(box.x),
    top: mmToPt(box.y),
    width: mmToPt(box.width),
    height: mmToPt(box.height),
  };
}

export function SheetDocument({
  layout,
  picture,
  pictureFill,
  title,
  caption,
  palette,
  faces = pdfFaces([]),
  documentTitle,
  author,
}: SheetDocumentProps) {
  const pageSize = { width: mmToPt(layout.page.widthMm), height: mmToPt(layout.page.heightMm) };
  const titleSize = mmToPt(layout.titleSizeMm);
  const captionSize = mmToPt(layout.captionSizeMm);
  const swatchSize = mmToPt(layout.swatchTextSizeMm);
  return (
    <Document title={documentTitle} author={author} creator="Notch" producer="Notch">
      <Page size={pageSize} style={{ backgroundColor: "#FFFFFF" }}>
        {layout.pictureBox && picture ? (
          layout.fit === "cover" ? (
            <View style={{ ...at(layout.pictureBox), overflow: "hidden", backgroundColor: pictureFill }}>
              {/* react-pdf's Image is a PDF image, not an <img>: it takes no alt. */}
              {/* eslint-disable-next-line jsx-a11y/alt-text */}
              <Image
                src={picture}
                style={{ width: mmToPt(layout.pictureBox.width), height: mmToPt(layout.pictureBox.height), objectFit: "cover" }}
              />
            </View>
          ) : layout.imageRect ? (
            // eslint-disable-next-line jsx-a11y/alt-text
            <Image src={picture} style={at(layout.imageRect)} />
          ) : null
        ) : null}
        {layout.titleBox ? (
          <Text style={{ ...at(layout.titleBox), fontFamily: faces.serif, fontSize: titleSize, lineHeight: 1, color: "#17181F" }}>
            {title}
          </Text>
        ) : null}
        {layout.captionBox ? (
          <Text
            style={{ ...at(layout.captionBox), fontFamily: faces.sans, fontSize: captionSize, lineHeight: 1.3, color: "#4A4D57" }}
          >
            {caption}
          </Text>
        ) : null}
        {layout.paletteBoxes.map((box, index) => {
          const color = palette[index];
          return color ? <View key={index} style={{ ...at(box), backgroundColor: color.hex }} /> : null;
        })}
        {layout.swatchRows.map((row, index) => {
          const color = palette[index];
          if (!color) return null;
          return (
            <Fragment key={`swatch-${index}`}>
              <View style={{ ...at(row.chip), backgroundColor: color.hex }} />
              <Text
                style={{ ...at(row.name), fontFamily: faces.sans, fontSize: swatchSize, lineHeight: 1.3, color: "#17181F" }}
              >
                {color.name}
              </Text>
              <Text
                style={{ ...at(row.hex), fontFamily: faces.mono, fontSize: swatchSize * 0.9, lineHeight: 1.3, color: "#4A4D57" }}
              >
                {color.hex.toUpperCase()}
              </Text>
            </Fragment>
          );
        })}
      </Page>
    </Document>
  );
}

"use client";

import { Fragment, type CSSProperties } from "react";
import { cx } from "@/lib/cx";
import { PDF_COLORS } from "@/lib/pdf/theme";
import { formatPageSize, matchPaperSize } from "@/lib/print";
import type { BoxMm, SheetLayout } from "./paper-layout";

// The paper print on screen (PrintStudio.dc.html:56-65): the sheet as the PDF will be, from the
// same layout (./paper-layout.ts), drawn in percent of the page so it scales to the space.
// The page is white, as printed (the PDF's own page color, not a UI surface). The trim line
// is dashed where the page has bleed; when the artwork touches the edge without bleed, the
// edge is marked in the bleed check's warning color and the sentence under the sheet says so
// (the mockup's "Image touches the edge: needs 3 mm bleed"), so color is never the only sign.
// The colorway sheet lists each color with its name and hex in words beside its chip.

export interface PaperPreviewProps {
  layout: SheetLayout;
  picture: { src: string; alt: string } | null;
  title: string;
  caption: string;
  palette: { name: string; hex: string }[];
  /** The bleed check's warning, said under the sheet. */
  bleedWarning: boolean;
  className?: string;
}

export function PaperPreview({ layout, picture, title, caption, palette, bleedWarning, className }: PaperPreviewProps) {
  const { page } = layout;
  const place = (box: BoxMm): CSSProperties => ({
    position: "absolute",
    left: `${(box.x / page.widthMm) * 100}%`,
    top: `${(box.y / page.heightMm) * 100}%`,
    width: `${(box.width / page.widthMm) * 100}%`,
    height: `${(box.height / page.heightMm) * 100}%`,
  });
  // Type in container units: a size in mm as a share of the page's width.
  const type = (mm: number): CSSProperties => ({ fontSize: `${(mm / page.widthMm) * 100}cqw` });
  const landscape = page.widthMm >= page.heightMm;
  const sheet = matchPaperSize(layout.trim);

  return (
    <figure className={cx("flex w-full flex-col items-center gap-3", className)}>
      <div
        className={cx("@container relative w-full shadow-preview", landscape ? "max-w-[600px]" : "max-w-[min(420px,100%)]")}
        style={{ aspectRatio: `${page.widthMm} / ${page.heightMm}`, backgroundColor: PDF_COLORS.page }}
      >
        {layout.pictureBox && picture ? (
          <div className="overflow-hidden" style={place(layout.pictureBox)}>
            {/* A stored file of the student's, placed as it prints. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={picture.src}
              alt={picture.alt}
              className={cx("size-full", layout.fit === "cover" ? "object-cover" : "object-contain")}
            />
          </div>
        ) : layout.pictureBox ? (
          <div className="bg-paper-2" style={place(layout.pictureBox)} />
        ) : null}
        {layout.titleBox ? (
          <p className="font-serif leading-none text-night" style={{ ...place(layout.titleBox), ...type(layout.titleSizeMm) }}>
            {title}
          </p>
        ) : null}
        {layout.captionBox ? (
          <p
            className="truncate leading-tight"
            style={{ ...place(layout.captionBox), ...type(layout.captionSizeMm), color: PDF_COLORS.ink2 }}
          >
            {caption}
          </p>
        ) : null}
        {layout.paletteBoxes.map((box, index) =>
          palette[index] ? (
            <span key={index} aria-hidden="true" style={{ ...place(box), backgroundColor: palette[index].hex }} />
          ) : (
            <span key={index} aria-hidden="true" className="border border-line-soft" style={place(box)} />
          ),
        )}
        {layout.swatchRows.map((row, index) =>
          palette[index] ? (
            <Fragment key={index}>
              <span aria-hidden="true" style={{ ...place(row.chip), backgroundColor: palette[index].hex }} />
              <span className="truncate leading-tight text-night" style={{ ...place(row.name), ...type(layout.swatchTextSizeMm) }}>
                {palette[index].name}
              </span>
              <span
                className="truncate font-mono leading-tight"
                style={{ ...place(row.hex), ...type(layout.swatchTextSizeMm * 0.9), color: PDF_COLORS.ink2 }}
              >
                {palette[index].hex.toUpperCase()}
              </span>
            </Fragment>
          ) : null,
        )}
        {layout.bleedMm > 0 ? (
          <span
            aria-hidden="true"
            className="pointer-events-none border border-dashed border-indigo/70"
            style={place({ x: layout.bleedMm, y: layout.bleedMm, width: layout.trim.widthMm, height: layout.trim.heightMm })}
          />
        ) : bleedWarning ? (
          <span aria-hidden="true" className="pointer-events-none absolute inset-2 border border-dashed border-warning" />
        ) : null}
      </div>
      <figcaption className="flex flex-col items-center gap-1 text-center">
        <span className="font-mono text-12 text-ink-2">
          {formatPageSize(layout.trim)}
          {sheet ? `, ${sheet.name} ${sheet.orientation}` : ""}
          {layout.bleedMm > 0 ? `, ${layout.bleedMm} mm bleed` : ""}
        </span>
        {bleedWarning ? (
          <span className="font-mono text-12 text-warning-ink">The picture touches the edge: add 3 mm bleed</span>
        ) : null}
      </figcaption>
    </figure>
  );
}

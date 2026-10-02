import "client-only";

import type { PaletteColor } from "@/lib/types";
import { drawCover } from "./print-pixels";
import type { SheetLayout } from "./sheet-layout";

// Draws the colorway sheet (sheet-layout.ts gives every position in mm) at any scale: a small
// preview in the export panel, and the 300 DPI file. The student's print is the art, so the
// sheet stays quiet: white paper, the print's name in Instrument Serif, the project and the
// student in Hanken Grotesk, and every color's name and hex in IBM Plex Mono (the mono
// allow-list: named-palette labels and hex codes).

export interface SheetColorway {
  name: string;
  /** The recolored print. */
  picture: HTMLCanvasElement;
  /** Its colors, each once, the biggest areas first. */
  colors: PaletteColor[];
}

export interface SheetContent {
  /** The print: "Ajrakh board, half-drop, 28 cm". */
  title: string;
  project: string;
  student: string;
  /** "6 colors  |  3 Oct 2026". */
  meta: string;
  colorways: SheetColorway[];
}

const PAPER = "#FFFFFF";
const INK = "#17181F";
const INK_2 = "#4A4D57";
const LINE = "#C9CBC3";

interface Families {
  serif: string;
  sans: string;
  mono: string;
}

function families(): Families {
  const style = getComputedStyle(document.documentElement);
  return {
    serif: style.getPropertyValue("--font-serif").trim() || "Georgia, serif",
    sans: style.getPropertyValue("--font-sans").trim() || "system-ui, sans-serif",
    mono: style.getPropertyValue("--font-mono").trim() || "ui-monospace, monospace",
  };
}

/** Waits for the three faces, so the file is never set in a fallback font. */
export async function loadSheetFonts(): Promise<void> {
  const names = families();
  try {
    await Promise.all([
      document.fonts.load(`400 40px ${names.serif}`),
      document.fonts.load(`400 14px ${names.sans}`),
      document.fonts.load(`600 14px ${names.sans}`),
      document.fonts.load(`400 12px ${names.mono}`),
    ]);
  } catch {
    // A face that fails to load leaves the fallback; the sheet still draws.
  }
}

/** Text cut with an ellipsis to fit `width`. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > width) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** Draws the whole sheet into `canvas`, sized to the page at `pxPerMm`. */
export function drawSheet(canvas: HTMLCanvasElement, layout: SheetLayout, content: SheetContent, pxPerMm: number): void {
  canvas.width = Math.round(layout.page.widthMm * pxPerMm);
  canvas.height = Math.round(layout.page.heightMm * pxPerMm);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const mm = (value: number) => value * pxPerMm;
  const names = families();
  const font = (weight: number, sizeMm: number, family: string) => `${weight} ${mm(sizeMm)}px ${family}`;
  const right = layout.page.widthMm - layout.margin;
  const contentWidth = right - layout.margin;

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textBaseline = "alphabetic";
  ctx.imageSmoothingQuality = "high";

  // The title band: the print, the project, and the sheet's facts in mono on the right.
  ctx.fillStyle = INK;
  ctx.font = font(400, layout.text.title, names.serif);
  ctx.textAlign = "left";
  ctx.fillText(fit(ctx, content.title, mm(contentWidth * 0.72)), mm(layout.margin), mm(layout.titleY));
  ctx.fillStyle = INK_2;
  ctx.font = font(400, layout.text.meta, names.sans);
  ctx.fillText(fit(ctx, content.project, mm(contentWidth * 0.6)), mm(layout.margin), mm(layout.metaY));
  ctx.font = font(400, layout.text.meta * 0.92, names.mono);
  ctx.textAlign = "right";
  ctx.fillText(content.meta, mm(right), mm(layout.metaY));
  ctx.fillStyle = LINE;
  ctx.fillRect(mm(layout.margin), mm(layout.ruleY), mm(contentWidth), Math.max(1, mm(0.25)));

  layout.cells.forEach((cell, i) => {
    const colorway = content.colorways[i];
    if (!colorway) return;
    const { image } = cell;
    drawCover(ctx, colorway.picture, mm(image.x), mm(image.y), mm(image.width), mm(image.height));
    ctx.strokeStyle = LINE;
    ctx.lineWidth = Math.max(1, mm(0.2));
    ctx.strokeRect(mm(image.x), mm(image.y), mm(image.width), mm(image.height));

    ctx.textAlign = "left";
    ctx.fillStyle = INK;
    ctx.font = font(600, layout.text.name, names.sans);
    ctx.fillText(fit(ctx, colorway.name, mm(cell.box.width)), mm(cell.box.x), mm(cell.nameY));

    cell.colors.forEach((slot, c) => {
      const color = colorway.colors[c];
      if (!color) return;
      ctx.fillStyle = color.hex;
      ctx.fillRect(mm(slot.x), mm(slot.y), mm(layout.chip), mm(layout.chip));
      ctx.strokeStyle = LINE;
      ctx.strokeRect(mm(slot.x), mm(slot.y), mm(layout.chip), mm(layout.chip));
      const textX = slot.x + layout.chip + 1.6;
      const room = slot.width - layout.chip - 1.6;
      const baseline = slot.y + layout.chip - 0.45;
      ctx.font = font(400, layout.text.color, names.mono);
      ctx.fillStyle = INK_2;
      ctx.textAlign = "right";
      ctx.fillText(color.hex, mm(textX + room), mm(baseline));
      const hexWidth = ctx.measureText(`${color.hex}  `).width;
      ctx.fillStyle = INK;
      ctx.textAlign = "left";
      ctx.fillText(fit(ctx, color.name, mm(room) - hexWidth), mm(textX), mm(baseline));
    });
  });

  ctx.textAlign = "left";
  ctx.fillStyle = INK_2;
  ctx.font = font(400, layout.text.meta * 0.92, names.sans);
  ctx.fillText(content.student, mm(layout.margin), mm(layout.footerY));
}

import { fileTypeName, type ColorMode, type PrintMethod } from "../preflight/fabric";
import { DEFAULT_FABRIC_WIDTH_CM, fabricWidthLabel } from "../repeat/fit";
import { layoutShift } from "../repeat/layout";
import { DEFAULT_DPI, formatTileSize } from "../repeat/size";
import type { RepeatLayout } from "../repeat/types";
import { presetById, type PresetId } from "./presets";
import type { Orientation } from "./sizes";
import type { PartnerType, PrintPartner } from "./types";

// The print partner handoff (docs/BRANCH_AI_PLAN.md §6.3: "a share link plus a WhatsApp/email
// message with specs (size, fabric, quantity) prefilled"; no ordering or payment in the app).
// The messages are the mockup's (PrintStudio.dc.html:118), built from the student's real
// settings:
//
//   fabric  "Hi, I would like 1 m digitally printed on cotton khadi, 44 inch width. Tile 28 x
//           28 cm, repeat file attached (PNG, 300 DPI, RGB). Name: Aditi Rao."
//   paper   "Hi, please print 1 copy of the attached A3 board on 250 gsm matte, landscape,
//           trimmed to size. PDF with fonts embedded. Name: Aditi Rao."
//
// Anything the student has not given stays a bracketed placeholder ("[fabric]", "[paper]",
// "[Your name]") for them to fill in before sending; findPlaceholders lists what is left. A
// share link replaces "attached" with "linked below" and goes on its own last line, so the
// chat app links it cleanly. A repeat that is not straight says its layout, since the
// printer has to set it ("Tile 28 x 28 cm in a half-drop repeat, file attached"). A file that
// is the straight-repeat block of such a repeat gives the block's size, which is what the
// printer sets, and names the tile and layout it holds ("Tile 56 x 28 cm (28 x 28 cm tiles in
// a half-drop, set out to repeat straight), repeat file attached"), so the message matches
// both the file and the student's preview.

export const NAME_PLACEHOLDER = "[Your name]";
export const FABRIC_PLACEHOLDER = "[fabric]";
export const PAPER_PLACEHOLDER = "[paper]";
export const LENGTH_PLACEHOLDER = "[length]";

/** The partner placeholders by kind (PrintStudio.dc.html:114), when no partner is picked. */
export const PARTNER_PLACEHOLDER: Record<PartnerType, string> = {
  textile: "[Digital textile printer]",
  paper: "[Paper print shop]",
};

export interface FabricHandoff {
  medium: "fabric";
  studentName: string | null;
  /** Metres to print. Default 1 (digital printers work from 1 m, §1.4). */
  quantityM?: number;
  /** The base cloth, e.g. "cotton khadi". */
  fabric: string | null;
  /** Default 112 cm (44 inch). */
  fabricWidthCm?: number;
  /** Default digital. */
  method?: PrintMethod;
  /** For screen printing: the number of colors (screens). */
  colorCount?: number | null;
  tileWidthCm: number;
  tileHeightCm: number;
  /** Default straight. Pass straight when the file is the straight-repeat block. */
  layout?: RepeatLayout;
  /** When the file is the straight-repeat block of a repeat that drops or steps: that repeat's tile and layout. */
  blockOf?: { tileWidthCm: number; tileHeightCm: number; layout: RepeatLayout; offsetXPct?: number; offsetYPct?: number } | null;
  offsetXPct?: number;
  offsetYPct?: number;
  /** Default "png". */
  fileType?: string;
  /** Default 300. */
  dpi?: number;
  /** Default RGB. */
  colorMode?: ColorMode;
  shareUrl?: string | null;
}

export interface PaperHandoff {
  medium: "paper";
  /** A paper preset (any but fabric_sample). */
  preset: PresetId;
  studentName: string | null;
  /** Default 1. */
  copies?: number;
  /** The stock, e.g. "250 gsm matte". Default: the preset's suggestion, else a placeholder. */
  paper?: string | null;
  /** Default: the preset's. */
  orientation?: Orientation;
  /** Bleed in the file, in mm. Default 0. */
  bleedMm?: number;
  /** For a multi-page PDF (the portfolio). */
  pages?: number | null;
  shareUrl?: string | null;
}

export type Handoff = FabricHandoff | PaperHandoff;

/** The prefilled WhatsApp or email message. */
export function buildHandoffMessage(spec: Handoff): string {
  return spec.medium === "fabric" ? fabricMessage(spec) : paperMessage(spec);
}

function fabricMessage(spec: FabricHandoff): string {
  const quantity = positive(spec.quantityM ?? 1) ? `${trimNumber(spec.quantityM ?? 1)} m` : `${LENGTH_PLACEHOLDER} m`;
  const method =
    (spec.method ?? "digital") === "digital"
      ? "digitally printed"
      : positive(spec.colorCount ?? 0)
        ? `screen printed in ${spec.colorCount} ${spec.colorCount === 1 ? "color" : "colors"}`
        : "screen printed";
  const fabric = filled(spec.fabric) ?? FABRIC_PLACEHOLDER;
  const width = fabricWidthLabel(spec.fabricWidthCm ?? DEFAULT_FABRIC_WIDTH_CM);
  const repeat = repeatPhrase(spec.layout ?? "straight", spec.offsetXPct, spec.offsetYPct);
  const file = repeat ? "file" : "repeat file";
  const where = spec.shareUrl ? "linked below" : "attached";
  const size =
    positive(spec.tileWidthCm) && positive(spec.tileHeightCm)
      ? formatTileSize(spec.tileWidthCm, spec.tileHeightCm)
      : "[tile size]";
  const tile = blockNote(spec.blockOf) ? `${size} (${blockNote(spec.blockOf)})` : size;
  const mode = colorModeName(spec.colorMode ?? "rgb");
  const lines = [
    `Hi, I would like ${quantity} ${method} on ${fabric}, ${width} width. ` +
      `Tile ${tile}${repeat}, ${file} ${where} (${fileTypeName(spec.fileType ?? "png")}, ${spec.dpi ?? DEFAULT_DPI} DPI, ${mode}). ` +
      `Name: ${filled(spec.studentName) ?? NAME_PLACEHOLDER}.`,
  ];
  if (spec.shareUrl) lines.push(spec.shareUrl);
  return lines.join("\n");
}

function paperMessage(spec: PaperHandoff): string {
  const preset = presetById(spec.preset);
  if (!preset.page) throw new Error(`"${spec.preset}" is printed on fabric; use a fabric handoff.`);
  const copies = spec.copies ?? 1;
  const count = positive(copies) && Number.isInteger(copies) ? `${copies} ${copies === 1 ? "copy" : "copies"}` : "[copies]";
  const pages = spec.pages && Number.isInteger(spec.pages) && spec.pages > 1 ? ` (${spec.pages} pages)` : "";
  const what = spec.shareUrl ? `the ${preset.handoff.noun}${pages} linked below` : `the attached ${preset.handoff.noun}${pages}`;
  const paper = filled(spec.paper) ?? preset.handoff.paper ?? PAPER_PLACEHOLDER;
  const orientation = spec.orientation ?? preset.page.orientation;
  const bleed = positive(spec.bleedMm ?? 0) ? `, with ${trimNumber(spec.bleedMm ?? 0)} mm bleed` : "";
  const lines = [
    `Hi, please print ${count} of ${what} on ${paper}, ${orientation}${bleed}, trimmed to size. ` +
      `PDF with fonts embedded. Name: ${filled(spec.studentName) ?? NAME_PLACEHOLDER}.`,
  ];
  if (spec.shareUrl) lines.push(spec.shareUrl);
  return lines.join("\n");
}

/** The email subject: "Print request: 1 m on cotton khadi", "Print request: 1 copy of an A3 board". */
export function buildHandoffSubject(spec: Handoff): string {
  if (spec.medium === "fabric") {
    const quantity = positive(spec.quantityM ?? 1) ? `${trimNumber(spec.quantityM ?? 1)} m` : `${LENGTH_PLACEHOLDER} m`;
    return `Print request: ${quantity} on ${filled(spec.fabric) ?? FABRIC_PLACEHOLDER}`;
  }
  const { noun } = presetById(spec.preset).handoff;
  const copies = spec.copies ?? 1;
  if (copies === 1) return `Print request: 1 copy of ${/^(A[0-9]|[aeiou])/.test(noun) ? "an" : "a"} ${noun}`;
  return positive(copies) && Number.isInteger(copies)
    ? `Print request: ${copies} copies of the ${noun}`
    : `Print request: the ${noun}`;
}

/**
 * " in a half-drop repeat", " with a 33% drop", or "" for straight: how the printer sets the
 * tile. Custom offsets of 0 are a straight repeat.
 */
function repeatPhrase(layout: RepeatLayout, offsetXPct?: number, offsetYPct?: number): string {
  if (layout === "half_drop") return " in a half-drop repeat";
  if (layout === "brick") return " in a brick repeat";
  if (layout === "mirror") return " in a mirror repeat";
  if (layout === "custom") {
    const { drop, step } = layoutShift({ layout, offsetXPct, offsetYPct });
    if (drop > 0) return ` with a ${trimNumber(Math.round(drop * 1000) / 10)}% drop`;
    if (step > 0) return ` with a ${trimNumber(Math.round(step * 1000) / 10)}% step`;
  }
  return "";
}

/** "28 x 28 cm tiles in a half-drop, set out to repeat straight", or null when there is no block. */
function blockNote(blockOf: FabricHandoff["blockOf"]): string | null {
  if (!blockOf || !positive(blockOf.tileWidthCm) || !positive(blockOf.tileHeightCm)) return null;
  const phrase = repeatPhrase(blockOf.layout, blockOf.offsetXPct, blockOf.offsetYPct).replace(/ repeat$/, "");
  if (!phrase) return null;
  return `${formatTileSize(blockOf.tileWidthCm, blockOf.tileHeightCm)} tiles${phrase}, set out to repeat straight`;
}

function colorModeName(mode: ColorMode): string {
  return mode === "grayscale" ? "grayscale" : mode.toUpperCase();
}

/** Bracketed placeholders still in a message, once each: ["[fabric]", "[Your name]"]. */
export function findPlaceholders(text: string): string[] {
  return [...new Set(text.match(/\[[^\][\n]+\]/g) ?? [])];
}

/** A WhatsApp click-to-chat link. Without a number, WhatsApp asks whom to send it to. */
export function whatsappLink(message: string, phone?: string | null): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/** A mailto link with the subject and message. Without a usable address, the mail app asks for one. */
export function emailLink(message: string, subject: string, email?: string | null): string {
  const address = email && /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(email.trim()) ? email.trim() : "";
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message.replace(/\n/g, "\r\n"))}`;
}

export interface HandoffBundle {
  /** The partner's name, or the placeholder when none is picked. */
  partnerName: string;
  message: string;
  subject: string;
  whatsappUrl: string;
  emailUrl: string;
  /** Placeholders left in the message: ask the student to fill them before sending. */
  placeholders: string[];
}

/** Everything the "Send to a print partner" step shows for a partner (or none yet). */
export function prepareHandoff(spec: Handoff, partner: PrintPartner | null): HandoffBundle {
  const message = buildHandoffMessage(spec);
  const subject = buildHandoffSubject(spec);
  const type: PartnerType = spec.medium === "fabric" ? "textile" : "paper";
  return {
    partnerName: partner?.name ?? PARTNER_PLACEHOLDER[type],
    message,
    subject,
    whatsappUrl: whatsappLink(message, partner?.contact.whatsapp),
    emailUrl: emailLink(message, subject, partner?.contact.email),
    placeholders: findPlaceholders(message),
  };
}

function positive(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function filled(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** 1 → "1", 1.5 → "1.5", 0.25 → "0.25" (at most two decimals). */
function trimNumber(value: number): string {
  return String(Math.round(value * 100) / 100);
}

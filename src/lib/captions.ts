import type { Item } from "./types";

// Where an item came from, in the words the mockups use. One rule per source, so the same
// data always reads the same way (see the comment in src/lib/mock/items.ts).

type CaptionSource = Pick<Item, "source" | "source_label">;

/**
 * The Swatchbook caption: "Pinterest, Ajrakh board", "Camera, Fort Kochi",
 * "Website, monsoon sky", "Instagram, share sheet", "Material library, kora", and a research
 * save's publisher: "Research, Victoria and Albert Museum".
 */
export function sourceCaption({ source, source_label: label }: CaptionSource): string {
  switch (source) {
    case "pinterest":
      return label ? `Pinterest, ${label}` : "Pinterest";
    case "instagram":
      return label ? `Instagram, ${label}` : "Instagram";
    case "camera":
      return label ? `Camera, ${label}` : "Camera";
    case "web":
      return label ? `Website, ${label}` : "Website";
    case "share_sheet":
      return label ? `${label}, share sheet` : "Share sheet";
    case "upload":
      return label ?? "Upload";
    case "research":
      return label ? `Research, ${label}` : "Research";
  }
}

/** The short caption under "Just saved to your Swatchbook" on Today: "From camera". */
export function savedFromCaption({ source, source_label: label }: CaptionSource): string {
  switch (source) {
    case "pinterest":
      return "From Pinterest";
    case "instagram":
      return "From Instagram";
    case "camera":
      return "From camera";
    case "web":
      return "From a website";
    case "share_sheet":
      return label ? `From ${label}` : "From the share sheet";
    case "upload":
      return "Uploaded";
    case "research":
      return "From research";
  }
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/**
 * The line under the title in the Swatchbook's detail panel: "Saved from your camera, Fort
 * Kochi" (Swatchbook.dc.html:80). A sentence, so labels after "Uploaded" lose their capital.
 */
export function savedFromLine({ source, source_label: label }: CaptionSource): string {
  const place = label ? `, ${label}` : "";
  switch (source) {
    case "pinterest":
      return `Saved from Pinterest${place}`;
    case "instagram":
      return `Saved from Instagram${place}`;
    case "camera":
      return `Saved from your camera${place}`;
    case "web":
      return `Saved from a website${place}`;
    case "share_sheet":
      return label ? `Shared from ${label}` : "Saved from the share sheet";
    case "upload":
      return label ? `Uploaded, ${lowerFirst(label)}` : "Uploaded";
    case "research":
      return `Saved from research${place}`;
  }
}

/** Camera and app file names that say nothing about the picture: "IMG_2041", "PXL_20260912_101500", "image (3)". */
const GENERIC_FILE_NAME = /^(img|dsc|dscn|dcim|pxl|mvimg|image|photo|picture|blob|untitled|file|download)[\s\d_.()-]*$/i;

/**
 * An upload's original file name as its label, when it names the picture: "khadi-swatch_02.jpg"
 * is "khadi swatch 02". null for a camera's or an app's file name ("IMG_2041.HEIC").
 */
export function uploadLabel(fileName: string | null | undefined): string | null {
  if (!fileName) return null;
  const base = fileName.replace(/\.[a-z0-9]{1,5}$/i, "");
  const words = base.replace(/[_]+/g, " ").replace(/(?<=\S)-(?=\S)/g, " ").replace(/\s+/g, " ").trim().slice(0, 80).trim();
  if (!words || !/\p{L}/u.test(words) || GENERIC_FILE_NAME.test(words)) return null;
  return words;
}

/** "Oct 3" for a stored time, read as a calendar day in India. */
function savedDay(createdAt: string): string {
  const time = new Date(createdAt);
  if (Number.isNaN(time.getTime())) return "";
  return time.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "Asia/Kolkata" });
}

/**
 * What a picture is called in pickers and tiles: its title; else, for the student's own upload
 * or capture without a name, "Picture, Oct 3"; else its source caption ("Pinterest, Ajrakh
 * board", an upload's file name). Never a bare "Upload".
 */
export function itemLabel(item: Pick<Item, "title" | "source" | "source_label" | "created_at">): string {
  const title = item.title?.trim();
  if (title) return title;
  if ((item.source === "upload" || item.source === "camera") && !item.source_label?.trim()) {
    const day = savedDay(item.created_at);
    return day ? `Picture, ${day}` : "Picture";
  }
  return sourceCaption(item);
}

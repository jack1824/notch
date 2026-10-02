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

import type { ImageUse, LicenceCode, ResourceLicence, SaveVia, SourceId } from "./types";

// Licences on research cards (the research judge report §1.2 and §1.4; archives report §3):
// every card says what its picture's licence lets the student do, in plain words, and a second
// label, "Design © its maker", where the picture shows a garment or a designer's object, because
// a CC licence on a photograph never licenses the design in it. Labels are sentence case and
// never in capitals; codes come from the record's own rights field, never from a model.

const BASE: Readonly<Record<LicenceCode, { label: string; imageUse: ImageUse }>> = {
  CC0: { label: "CC0, free to reuse", imageUse: "open" },
  PDM: { label: "Public domain", imageUse: "open" },
  "CC-BY": { label: "CC BY, credit the author", imageUse: "attribution" },
  "CC-BY-SA": { label: "CC BY-SA, credit and share alike", imageUse: "attribution" },
  "CC-BY-ND": { label: "CC BY-ND, credit, no changes", imageUse: "attribution" },
  "CC-BY-NC": { label: "CC BY-NC, non-commercial, credit", imageUse: "non_commercial" },
  "CC-BY-NC-SA": { label: "CC BY-NC-SA, non-commercial, share alike", imageUse: "non_commercial" },
  "CC-BY-NC-ND": { label: "CC BY-NC-ND, non-commercial, no changes", imageUse: "non_commercial" },
  InC: { label: "In copyright, view on the source's site", imageUse: "view_only" },
  museum_terms: { label: "Museum's terms, view only", imageUse: "view_only" },
  public_register: { label: "Public register, cite and link", imageUse: "view_only" },
  unknown: { label: "Licence not given, check the source", imageUse: "view_only" },
};

/** A licence as the card shows it. `version` ("4.0") goes into the CC labels. */
export function licence(code: LicenceCode, options: { version?: string | null; url?: string | null; label?: string } = {}): ResourceLicence {
  const base = BASE[code];
  let label = options.label ?? base.label;
  if (!options.label && options.version && code.startsWith("CC-")) {
    // "CC BY-SA 4.0, credit and share alike"
    label = label.replace(/^(CC [A-Z-]+)/, `$1 ${options.version}`);
  }
  return { code, label, url: options.url ?? null, imageUse: base.imageUse };
}

/** Whether the picture may be reused with credit at most: CC0, public domain, CC BY, CC BY-SA. */
export function isOpen(code: LicenceCode): boolean {
  return code === "CC0" || code === "PDM" || code === "CC-BY" || code === "CC-BY-SA";
}

/** Whether the code is one of the Creative Commons licences (any terms) or public domain. */
export function isCreativeCommons(code: LicenceCode): boolean {
  return code === "CC0" || code === "PDM" || code.startsWith("CC-");
}

const CC_PATH = /creativecommons\.org\/licen[sc]es\/([a-z-]+)\/(\d(?:\.\d)?)/i;

/**
 * A rights URI (Europeana `rights`, Crossref `license.URL`, Openverse `license_url`) as a
 * licence: creativecommons.org zero and mark are CC0 and public domain, licenses/by-nc-sa/4.0
 * is CC BY-NC-SA 4.0, rightsstatements.org InC is in copyright; anything else is unknown.
 */
export function licenceFromUri(uri: string | null | undefined): ResourceLicence {
  const value = (uri ?? "").trim();
  if (/creativecommons\.org\/publicdomain\/zero/i.test(value)) return licence("CC0", { url: value });
  if (/creativecommons\.org\/publicdomain\/mark/i.test(value)) return licence("PDM", { url: value });
  const cc = CC_PATH.exec(value);
  if (cc) {
    const code = ccCode(cc[1]);
    if (code) return licence(code, { version: cc[2], url: value });
  }
  if (/rightsstatements\.org\/vocab\/(InC|CNE|UND)/i.test(value)) return licence("InC", { url: value });
  if (/rightsstatements\.org\/vocab\/NoC/i.test(value)) return licence("PDM", { url: value, label: "No copyright" });
  return licence("unknown", { url: value || null });
}

function ccCode(terms: string): LicenceCode | null {
  switch (terms.toLowerCase()) {
    case "by":
      return "CC-BY";
    case "by-sa":
      return "CC-BY-SA";
    case "by-nd":
      return "CC-BY-ND";
    case "by-nc":
      return "CC-BY-NC";
    case "by-nc-sa":
      return "CC-BY-NC-SA";
    case "by-nc-nd":
      return "CC-BY-NC-ND";
    default:
      return null;
  }
}

/**
 * A short licence name (Wikimedia Commons `LicenseShortName`, Openverse `license`):
 * "CC BY-SA 4.0", "CC0", "Public domain", "PD-old", "cc-by-nc 2.0".
 */
export function licenceFromShortName(name: string | null | undefined, url?: string | null): ResourceLicence {
  const value = (name ?? "").trim();
  if (!value) return url ? licenceFromUri(url) : licence("unknown");
  if (/^cc[\s-]?0\b|cc-zero/i.test(value)) return licence("CC0", { url: url ?? null });
  if (/^(public domain|pd\b|pd-)/i.test(value)) return licence("PDM", { url: url ?? null });
  const match = /^cc[\s-]+((?:by)(?:-(?:nc|sa|nd))*)\s*(\d(?:\.\d)?)?/i.exec(value);
  if (match) {
    const code = ccCode(match[1]);
    if (code) return licence(code, { version: match[2] ?? null, url: url ?? null });
  }
  return url ? licenceFromUri(url) : licence("unknown", { label: `${value}, check the source` });
}

/**
 * How a save keeps the resource's picture (the judge report §1.4, "Rule by source"): the API's
 * own picture when its licence is open or Creative Commons (Met public domain, Cleveland CC0,
 * Commons, Openverse, open Europeana items); the page's preview for the V&A (its API terms say
 * to use the API's image address, not a copy), YouTube and web pages; a link for everything
 * else (papers, books, Wikipedia, curated craft rows, in-copyright objects).
 */
export function saveViaFor(source: SourceId, code: LicenceCode, hasImage: boolean): SaveVia {
  switch (source) {
    case "vam":
    case "youtube":
    case "web":
      return "page_preview";
    case "met":
    case "cleveland":
    case "commons":
    case "openverse":
    case "europeana":
      return hasImage && isCreativeCommons(code) ? "api_image" : "link_only";
    default:
      return "link_only";
  }
}

/** The hosts each source's API pictures may be fetched from when saved (api_image), and only these. */
export const IMAGE_HOSTS: Readonly<Partial<Record<SourceId, readonly string[]>>> = {
  met: ["images.metmuseum.org"],
  cleveland: ["openaccess-cdn.clevelandart.org"],
  commons: ["upload.wikimedia.org", "thumb.wikimedia.org"],
  openverse: ["api.openverse.org", "live.staticflickr.com", "upload.wikimedia.org"],
  europeana: ["api.europeana.eu"],
};

/** The hosts a card may load a picture from directly (hotlink allowlist, judge §7.5). */
export const HOTLINK_HOSTS: readonly string[] = [
  "framemark.vam.ac.uk",
  "images.metmuseum.org",
  "openaccess-cdn.clevelandart.org",
  "upload.wikimedia.org",
  "thumb.wikimedia.org",
  "live.staticflickr.com",
  "covers.openlibrary.org",
  "i.ytimg.com",
  "api.europeana.eu",
  "api.openverse.org",
];

/** Whether a picture address may be shown on a card: https on an allowlisted host. */
export function isHotlinkable(src: string | null | undefined): boolean {
  if (!src) return false;
  try {
    const url = new URL(src);
    return url.protocol === "https:" && HOTLINK_HOSTS.includes(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

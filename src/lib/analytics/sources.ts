import type { EventSource } from "../types";

// Where a portfolio visit came from (docs/DATA_MODEL.md, "How events are recorded"): a ?ref=
// tag on the link the student shared, else the referrer. Pure, shared by the visit tracker
// (src/components/portfolio/VisitTracker.tsx) and the Front Row's share links.

/** The ?ref= values a link may carry, and the source each means ("ig" and "li" are short forms). */
const REF_ALIASES: Readonly<Record<string, EventSource>> = {
  instagram: "instagram",
  ig: "instagram",
  qr: "qr",
  linkedin: "linkedin",
  li: "linkedin",
  search: "search",
  other: "other",
};

/** The source a ?ref= value names, or null for none or an unknown one (the referrer decides then). */
export function sourceFromRef(ref: string | null | undefined): EventSource | null {
  if (!ref) return null;
  return REF_ALIASES[ref.trim().toLowerCase()] ?? null;
}

/**
 * The source a referrer means: Instagram (its in-app browser and l.instagram.com), LinkedIn
 * (and lnkd.in), any other site ("other"), or "direct" with none or a malformed one. A
 * referrer on the portfolio's own host is null: not a landing (a reload, a page opened from
 * the portfolio).
 */
export function sourceFromReferrer(referrer: string | null | undefined, ownHost: string): EventSource | null {
  if (!referrer) return "direct";
  let host: string;
  try {
    host = new URL(referrer).host.toLowerCase();
  } catch {
    return "direct";
  }
  if (!host) return "direct";
  if (host === ownHost.toLowerCase()) return null;
  const name = host.replace(/:\d+$/, "");
  if (name === "instagram.com" || name.endsWith(".instagram.com")) return "instagram";
  if (name === "linkedin.com" || name.endsWith(".linkedin.com") || name === "lnkd.in") return "linkedin";
  return "other";
}

/** The landing's source: the ?ref= tag when it names one, else the referrer. */
export function landingSource(ref: string | null | undefined, referrer: string | null | undefined, ownHost: string): EventSource | null {
  return sourceFromRef(ref) ?? sourceFromReferrer(referrer, ownHost);
}

/** The sources a student can tag a shared link with, in the Front Row's order. */
export const SHARE_REFS = ["instagram", "linkedin", "qr"] as const satisfies readonly EventSource[];

export type ShareRef = (typeof SHARE_REFS)[number];

/** "https://notch.app/aditirao?ref=qr": the portfolio link tagged with its source (none: the plain link). */
export function taggedLink(origin: string, portfolioPath: string, ref: EventSource | null): string {
  const base = `${origin.replace(/\/+$/, "")}${portfolioPath}`;
  return ref ? `${base}?ref=${ref}` : base;
}

/** How Front Row names each source (FrontRow.dc.html:83-89, with "Other sites" added and "QR cards" shortened). */
export const SOURCE_LABELS: Readonly<Record<EventSource, string>> = {
  instagram: "Instagram bio link",
  qr: "QR cards",
  linkedin: "LinkedIn",
  search: "Notch search",
  other: "Other sites",
  direct: "Direct",
};

/** The sources in Front Row's fixed order, so a source keeps its place when the period changes. */
export const SOURCE_ORDER: readonly EventSource[] = ["instagram", "qr", "linkedin", "search", "other", "direct"];

import type { Maker, ResourceDraft } from "../types";

// Small helpers the adapters share: dates as records write them, the "Design © its maker" note,
// and reading loosely typed JSON without trusting it.

/** A year range from a record's date text: "1640-1650", "c. 1855", "early 20th century", "1800s". */
export function yearsOf(text: string | null | undefined): { from: number | null; to: number | null } | null {
  if (!text) return null;
  const value = text.toLowerCase();
  const years = [...value.matchAll(/\b(1[0-9]{3}|20[0-9]{2})\b/g)].map((match) => Number(match[1]));
  if (years.length === 0) {
    // "1800s" is a century; "1970s" a decade.
    const hundreds = /\b(1[0-9]|20)00s\b/.exec(value);
    if (hundreds) return { from: Number(hundreds[1]) * 100, to: Number(hundreds[1]) * 100 + 99 };
    const decade = /\b(1[0-9]{2}|20[0-9])0s\b/.exec(value);
    if (decade) return { from: Number(decade[1]) * 10, to: Number(decade[1]) * 10 + 9 };
  }
  if (years.length > 0) return { from: Math.min(...years), to: Math.max(...years) };
  const century = /\b(1[0-9]|20|[1-9])(?:st|nd|rd|th)\s*century\b/.exec(value);
  if (century) {
    const n = Number(century[1]);
    const start = (n - 1) * 100;
    if (/\bearly\b/.test(value)) return { from: start, to: start + 33 };
    if (/\b(mid|middle)\b/.test(value)) return { from: start + 33, to: start + 66 };
    if (/\blate\b/.test(value)) return { from: start + 66, to: start + 99 };
    return { from: start, to: start + 99 };
  }
  return null;
}

const GARMENT = /\b(dress|gown|coat|jacket|ensemble|suit|trousers|skirt|blouse|shirt|top|jumpsuit|overalls?|boiler ?suit|dungarees|shoe|shoes|boot|bag|handbag|hat|garment|outfit|look|collection)\b/i;

/**
 * "Design © its maker" for garments and designer objects (the archives report §3): the picture's
 * licence never covers the design in it. Shown on a garment-like object, and on any object a
 * named maker made after 1900.
 */
export function designNoteFor(kindText: string | null, makers: readonly Maker[], yearTo: number | null): string | null {
  if (kindText && GARMENT.test(kindText)) return "Design © its maker";
  if (makers.length > 0 && yearTo !== null && yearTo >= 1900) return "Design © its maker";
  return null;
}

/** A string field of a loosely typed record, trimmed; null when it is not a non-empty string. */
export function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** A number field, or null. */
export function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

/** An array field, or []. */
export function arr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** An object field, or {}. */
export function obj(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** Every text a card shows, joined, for the relevance and ranking checks. */
export function haystack(draft: ResourceDraft): string {
  const extra = draft.extra as Record<string, unknown> | null;
  const extraText = extra
    ? Object.values(extra)
        .filter((value): value is string => typeof value === "string")
        .join(" ")
    : "";
  return [
    draft.title,
    draft.snippet ?? "",
    draft.place ?? "",
    draft.date ?? "",
    ...draft.techniques,
    ...draft.materials,
    ...draft.makers.map((maker) => maker.name),
    extraText,
  ].join(" \n ");
}

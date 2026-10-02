// Resource ids for the research agent (the research judge report §1.2): the cards a run found
// are numbered R1..R24 in their final order, and the writer refers to a card only by that id,
// as it refers to a passage only by S1..S12. Every field of a card comes from a record; the
// writer sees a short line per card (kind, title, date, maker, publisher) and never its link.

export const MAX_RESOURCES = 24;

export const RESOURCE_IDS = [
  "R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8", "R9", "R10", "R11", "R12",
  "R13", "R14", "R15", "R16", "R17", "R18", "R19", "R20", "R21", "R22", "R23", "R24",
] as const;

export type ResourceId = (typeof RESOURCE_IDS)[number];

export function isResourceId(value: unknown): value is ResourceId {
  return typeof value === "string" && (RESOURCE_IDS as readonly string[]).includes(value);
}

/** A card as the writer sees it: no link, no picture. */
export interface ResourceForPrompt {
  id: ResourceId;
  kind: string;
  title: string;
  date: string | null;
  maker: string | null;
  place: string | null;
  publisher: string;
}

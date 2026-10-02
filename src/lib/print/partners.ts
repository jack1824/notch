import type { PartnerType, PrintPartner } from "./types";

// Print partners for the handoff (docs/BRANCH_AI_PLAN.md §6.3). Real partners arrive with
// N6's "Chennai pilot partners added"; until then the picker shows the mockup's bracketed
// placeholders (PrintStudio.dc.html:114-117). docs/mockups/README-v2.md: bracketed names are
// placeholders, never to be replaced with invented businesses. The mockup's "Near the NIFT
// Chennai campus" becomes the plain city (CLAUDE.md: never "NIFT" in copy; SCREENS.md, "Rules
// for building from the v2 mockups").

/** The mockup's placeholders: two per kind, first one preselected. */
export const PLACEHOLDER_PARTNERS: readonly PrintPartner[] = [
  {
    id: "placeholder-textile-1",
    name: "[Digital textile printer]",
    city: "Chennai",
    type: "textile",
    services: ["from 1 m"],
    contact: {},
    notes: null,
    active: true,
  },
  {
    id: "placeholder-textile-2",
    name: "[Second textile printer]",
    city: "Chennai",
    type: "textile",
    services: ["pickup or delivery"],
    contact: {},
    notes: null,
    active: true,
  },
  {
    id: "placeholder-paper-1",
    name: "[Paper print shop]",
    city: "Chennai",
    type: "paper",
    services: ["A3 to A0"],
    contact: {},
    notes: null,
    active: true,
  },
  {
    id: "placeholder-paper-2",
    name: "[Second print shop]",
    city: "Chennai",
    type: "paper",
    services: ["pickup or delivery"],
    contact: {},
    notes: null,
    active: true,
  },
];

/** True for a bracketed placeholder partner: never record it as print_exports.partner_id. */
export function isPlaceholderPartner(partner: Pick<PrintPartner, "name">): boolean {
  return /^\[.*\]$/.test(partner.name.trim());
}

/**
 * The partners to offer for a kind of print: active ones of that type, in the given city when
 * one is given, by name. Falls back to the placeholders when there are none yet.
 */
export function partnersFor(partners: readonly PrintPartner[], type: PartnerType, city?: string): PrintPartner[] {
  const matching = partners
    .filter((partner) => partner.active && partner.type === type)
    .filter((partner) => !city || partner.city.toLowerCase() === city.toLowerCase())
    .sort((a, b) => a.name.localeCompare(b.name));
  return matching.length > 0 ? matching : PLACEHOLDER_PARTNERS.filter((partner) => partner.type === type);
}

/** The line under a partner's name: the city, then its services ("Chennai", "from 1 m"). Join them as the UI likes. */
export function partnerMetaParts(partner: Pick<PrintPartner, "city" | "services">): string[] {
  return [partner.city, ...partner.services].filter((part) => part.trim().length > 0);
}

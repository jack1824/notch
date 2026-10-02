import type { CraftSourceRow, ResearchPlace } from "../types";
import { hasPhrase, KNOWN_PLACES, mentionsCraft } from "./aliases";
import type { PlaceCard, ResearchPlan } from "./types";

// "Go and see" (the research judge report §1.3): up to three places from research_places, chosen
// by code, Chennai first. Only verified facts are stored (each row cites its page and the date it
// was checked), so the card shows them as they are. A place counts when it bears on the crafts
// the question names (3 points), on their region (1) and on the topic (1 for a matching topic,
// 1 for a textile collection or library in that region); at least 2 points to be shown.

export const MAX_PLACES = 3;
const GENERAL_TOPICS = new Set(["textiles", "museum", "library"]);

export function placeCard(place: ResearchPlace): PlaceCard {
  return {
    id: place.id,
    name: place.name,
    city: place.city,
    whatIsThere: place.what_is_there,
    accessRules: place.access_rules,
    contactUrl: place.contact_url,
    sourceUrl: place.source_url,
    checkedOn: place.checked_on,
  };
}

/** The regions a question bears on: the plan's place, and the regions of the curated crafts it names. */
export function regionsFor(plan: ResearchPlan, matchedCrafts: readonly CraftSourceRow[]): string[] {
  const regions = new Set<string>();
  const known = plan.place ? KNOWN_PLACES.find((place) => place.name.toLowerCase() === plan.place!.toLowerCase()) : null;
  if (known?.region) regions.add(known.region);
  for (const row of matchedCrafts) for (const region of row.region.split("/")) if (region.trim()) regions.add(region.trim());
  return [...regions];
}

export function matchPlaces(places: readonly ResearchPlace[], plan: ResearchPlan, question: string, matchedCrafts: readonly CraftSourceRow[]): PlaceCard[] {
  const crafts = new Set(matchedCrafts.map((row) => row.craft));
  const regions = regionsFor(plan, matchedCrafts);
  const terms = [...plan.mustTerms, ...plan.expandTerms];
  return places
    .map((place, index) => {
      let score = 0;
      if (place.crafts.some((craft) => crafts.has(craft) || mentionsCraft(question, craft, []))) score += 3;
      const inRegion = place.regions.some((region) => regions.some((wanted) => hasPhrase(region, wanted) || hasPhrase(wanted, region)));
      if (inRegion) score += 1;
      if (place.topics.some((topic) => terms.some((term) => hasPhrase(term, topic) || hasPhrase(topic, term)))) score += 1;
      if (inRegion && place.topics.some((topic) => GENERAL_TOPICS.has(topic))) score += 1;
      return { place, index, score };
    })
    .filter((entry) => entry.score >= 2)
    .sort((a, b) => b.score - a.score || Number(b.place.city === "Chennai") - Number(a.place.city === "Chennai") || a.index - b.index)
    .slice(0, MAX_PLACES)
    .map((entry) => placeCard(entry.place));
}

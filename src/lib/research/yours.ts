import { fileHref } from "../files";
import type { Item } from "../types";
import { hasPhrase, spellingsOf } from "./aliases";
import type { ResearchPlan, YourItemCard } from "./types";

// "From your Swatchbook" (the research judge report §1.1): the student's own saved items whose
// title, tags or note use the plan's words, matched by code and shown beside the resources.
// Never sent to a search API, and never a resource the writer is told about.

export const MAX_YOURS = 6;

export function matchYourItems(items: readonly Item[], plan: ResearchPlan): YourItemCard[] {
  const terms = [...plan.mustTerms.flatMap(spellingsOf), ...plan.expandTerms];
  return items
    .map((item, index) => {
      const text = [item.title ?? "", item.note ?? "", ...item.tags].join(" \n ");
      const matched = [...new Set(terms.filter((term) => hasPhrase(text, term)))];
      const must = plan.mustTerms.some((term) => spellingsOf(term).some((spelling) => hasPhrase(text, spelling)));
      return { item, index, matched, score: matched.length + (must ? 2 : 0) };
    })
    .filter((entry) => entry.matched.length > 0 && entry.score >= 2)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, MAX_YOURS)
    .map((entry) => ({
      itemId: entry.item.id,
      title: entry.item.title?.trim() || "Untitled reference",
      imageSrc: entry.item.kind === "image" ? fileHref(entry.item.storage_path) : null,
      matchedOn: entry.matched.slice(0, 3),
    }));
}

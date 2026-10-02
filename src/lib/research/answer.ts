import type { ResearchPartnerInput, ResearchPartnerOutput } from "../ai/capabilities/research-partner";
import { isPassageId, type SourcedPassage } from "../ai/sources/passages";
import type { ResourceForPrompt } from "../ai/sources/resources";
import { makerLine } from "./credit";
import { isResourceId, type AnswerSource, type PlaceCard, type ResearchAnswer, type ResearchPlan, type Resource, type ResourceId, type Who } from "./types";

// Stage 6 and 7 of a run (the research judge report §3): what the writer
// (runCapability(research_partner), research mode) is given, and its checked answer as the
// drawer shows it. The writer sees each card as one short line (kind, title, date, maker,
// place, publisher), never a link or a picture; link-outs are not sent at all. Sources carry
// the card their passage came from, "Sources differ" for passages of one conflict group, and
// "applicant's statement" for GI registry text.

/** A conflict group among the passages sent: the passage ids and the curators' note. */
export interface PassageConflict {
  group: string;
  passageIds: string[];
  note: string | null;
}

/** The cards as the writer sees them. */
export function resourceLines(resources: readonly Resource[]): ResourceForPrompt[] {
  return resources
    .filter((resource) => resource.kind !== "search_link")
    .map((resource) => ({
      id: resource.id,
      kind: resource.kind === "text" ? (resource.tier === "encyclopedia" ? "encyclopedia" : "web page") : resource.kind,
      title: resource.title.slice(0, 200),
      date: resource.date?.slice(0, 60) ?? null,
      maker: resource.makers.length > 0 ? makerLine(resource.makers).slice(0, 160) : null,
      place: resource.place?.slice(0, 120) ?? null,
      publisher: resource.sourceName.slice(0, 160),
    }));
}

export function writerInput(args: {
  question: string;
  plan: ResearchPlan;
  resources: readonly Resource[];
  places: readonly PlaceCard[];
  conflicts: readonly PassageConflict[];
  itemIds?: readonly string[];
}): ResearchPartnerInput {
  return {
    mode: "research",
    question: args.question.slice(0, 500),
    item_ids: [...(args.itemIds ?? [])].slice(0, 20),
    topic: args.plan.topic.slice(0, 60) || null,
    withheld_names: [],
    resources: resourceLines(args.resources),
    covers: args.plan.covers.slice(0, 4),
    places: args.places.map((place) => `${place.name}, ${place.city}`).slice(0, 3),
    differs: args.conflicts
      .map((conflict) => ({ passage_ids: conflict.passageIds.filter(isPassageId).slice(0, 6), note: conflict.note?.slice(0, 800) ?? null }))
      .filter((conflict) => conflict.passage_ids.length > 0)
      .slice(0, 4),
  };
}

/** The finished answer as the drawer shows it: sources tied to their cards, gaps with who to ask. */
export function toAnswer(
  output: ResearchPartnerOutput,
  passages: readonly SourcedPassage[],
  passageRefs: ReadonlyMap<string, string>,
  resources: readonly Resource[],
  conflicts: readonly PassageConflict[],
  aiActionId: string | null,
  cached = false,
): ResearchAnswer {
  const byRef = new Map(resources.map((resource) => [resource.ref, resource.id]));
  const all: AnswerSource[] = output.sources.map((source) => {
    const ref = passageRefs.get(source.id);
    const passage = passages.find((candidate) => candidate.id === source.id);
    const conflict = conflicts.find((group) => group.passageIds.includes(source.id));
    return {
      id: source.id,
      title: source.title,
      url: source.url,
      publisher: source.publisher,
      kindLabel: source.kind_label,
      licence: source.licence,
      page: source.page,
      checkedOn: source.checked_on,
      quotes: source.quotes,
      resourceId: ref ? (byRef.get(ref) ?? null) : null,
      differs: conflict ? { group: conflict.group, note: conflict.note } : null,
      applicantStatement: passage?.kind === "gi_registry",
      ids: [source.id],
    };
  });
  // Two passages from one page are one source: the first id stands for both, quotes together.
  const sources: AnswerSource[] = [];
  for (const source of all) {
    const same = sources.find((known) => known.url === source.url);
    if (!same) {
      sources.push(source);
      continue;
    }
    same.ids.push(source.id);
    for (const quote of source.quotes) if (!same.quotes.includes(quote)) same.quotes.push(quote);
  }
  const known = new Set(resources.map((resource) => resource.id));
  return {
    claims: output.claims.map((claim) => ({ about: claim.about, text: claim.text, sourceId: claim.source_id, quote: claim.quote })),
    sources,
    notFound: output.not_found.map((entry) => ({ question: entry.question, who: (entry.who ?? null) as Who | null })),
    groups: (output.groups ?? []).map((group) => ({
      name: group.name,
      why: group.why,
      resourceIds: group.resource_ids.filter((id): id is ResourceId => isResourceId(id) && known.has(id)),
      itemIds: group.item_ids,
    })),
    lookCloser: (output.look_closer ?? [])
      .filter((prompt) => isResourceId(prompt.resource_id) && known.has(prompt.resource_id as ResourceId))
      .map((prompt) => ({ resourceId: prompt.resource_id as ResourceId, prompt: prompt.prompt })),
    nextQuestions: output.follow_up_questions,
    fromYours: output.from_your_references.map((reference) => ({ itemId: reference.item_id, why: reference.why })),
    aiActionId,
    cached,
  };
}

/**
 * "Add answer to stage notes": the claims with their quotes, then the sources with their licences
 * (CC BY-SA needs attribution), numbered as the drawer numbers them: a claim on a passage that
 * was merged into its page's source cites that source's number.
 */
export function answerAsNotes(answer: ResearchAnswer, question: string): string {
  const numberOf = (sourceId: string) => answer.sources.findIndex((source) => source.ids.includes(sourceId)) + 1;
  const lines: string[] = [`Research (Assistant): ${question}`];
  for (const claim of answer.claims) {
    const number = numberOf(claim.sourceId);
    lines.push(`- ${claim.text}${number > 0 ? ` [${number}]` : ""} "${claim.quote}"`);
  }
  for (const gap of answer.notFound) lines.push(`- No reliable source found for: ${gap.question.replace(/[.?!]+$/, "")}`);
  if (answer.sources.length > 0) {
    lines.push("", "Sources:");
    answer.sources.forEach((source, index) => {
      lines.push(`${index + 1}. ${source.title}, ${source.publisher}${source.licence ? `, ${source.licence}` : ""}. ${source.url}`);
    });
  }
  return lines.join("\n");
}

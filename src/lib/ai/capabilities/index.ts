import type { CapabilityDef, CapabilityId } from "../types";
import { briefDecoder, type BriefDecoderInput, type BriefDecoderOutput } from "./brief-decoder";
import { mockJury, mockJuryFeedback, type MockJuryInput, type MockJuryOutput } from "./mock-jury";
import { paletteSuggestions, type PaletteSuggestionsInput, type PaletteSuggestionsOutput } from "./palette-suggestions";
import { provocations, type ProvocationsInput, type ProvocationsOutput } from "./provocations";
import { rangeCritic, type RangeCriticCapabilityInput, type RangeCriticOutput } from "./range-critic";
import { researchPartner, type ResearchPartnerInput, type ResearchPartnerOutput } from "./research-partner";
import { technicalChecker, type TechnicalCheckerInput, type TechnicalCheckerOutput } from "./technical-checker";
import { writing, type WritingInput, type WritingOutput } from "./writing";

// The assistant's capabilities (docs/BRANCH_AI_PLAN.md §7.2), each a CapabilityDef
// (../types.ts): zod input and output schemas, instructions, build (the student's material
// as data, the request last), check, finish and the ai_actions summary.
//
// How the pipeline (run.ts) uses them:
// 1. input.parse the request; build(input, ctx) gives the instructions (they follow the
//    fixed prefix of principles.ts and are the same on every call, so providers can cache
//    them) and the parts: JSON blocks, "material" first, "sources" when there are passages,
//    "request" last, each of which run.ts wraps in its own <student_data> block. Every "<"
//    and ">" inside is a JSON escape, so no note can close a block.
// 2. output is the schema sent. Fields code owns are in it for the finished answer, and the
//    model is told to leave them empty: research_partner's sources, technical_checker's
//    issues, brief_decoder's milestone dates. They parse with .catch, so whatever the model
//    writes there can never fail an answer, and finish() overwrites them.
// 3. output.parse the answer, then check(): each issue is one line for the one repair call.
//    check() keeps to what only the model can put right (a quote that is not in its source,
//    an id that was not sent, a plan past the jury, a missing mid review, covers written as
//    an answer); what code can decide, such as the order, is finish()'s.
// 4. finish() fills in what code decides (dates from week offsets, sources from passage ids,
//    the easy-to-hard order, rule severities) and makes the answer safe on its own: it drops
//    quotes it cannot find (moving their topic to "No reliable source found"), ids that were
//    not sent, weeks past the jury and names that may not be published. run.ts fails an
//    action whose check issues survive the repair; finish() would make that answer safe too.
// 5. summary() is the ai_actions line, written by code from the finished answer.
//
// Every input has withheld_names (withhold.ts): names of people the student may not publish,
// replaced in everything sent (blocks()), in the finished answer and in the summary. Every
// request is bounded: at most MAX_ITEMS_SENT saved items with their notes cut short, research
// questions send only the references that bear on them, and writing's notes have a budget.
//
// N3 ships writing, brief_decoder, mock_jury (with its feedback turns, mockJuryFeedback) and
// research_partner; provocations, range_critic and technical_checker follow in N4 and N5.
// All are text modes for now (needs.vision false): pictures are read through their titles,
// notes, tags and palette names until a vision route is configured for them.

export interface CapabilityTypes {
  writing: { input: WritingInput; output: WritingOutput };
  brief_decoder: { input: BriefDecoderInput; output: BriefDecoderOutput };
  mock_jury: { input: MockJuryInput; output: MockJuryOutput };
  research_partner: { input: ResearchPartnerInput; output: ResearchPartnerOutput };
  provocations: { input: ProvocationsInput; output: ProvocationsOutput };
  range_critic: { input: RangeCriticCapabilityInput; output: RangeCriticOutput };
  technical_checker: { input: TechnicalCheckerInput; output: TechnicalCheckerOutput };
  palette_suggestions: { input: PaletteSuggestionsInput; output: PaletteSuggestionsOutput };
}

export type CapabilityInput<K extends CapabilityId> = CapabilityTypes[K]["input"];
export type CapabilityOutput<K extends CapabilityId> = CapabilityTypes[K]["output"];

export const CAPABILITIES: { [K in CapabilityId]: CapabilityDef<CapabilityInput<K>, CapabilityOutput<K>> } = {
  writing,
  brief_decoder: briefDecoder,
  mock_jury: mockJury,
  research_partner: researchPartner,
  provocations,
  range_critic: rangeCritic,
  technical_checker: technicalChecker,
  palette_suggestions: paletteSuggestions,
};

export function capability<K extends CapabilityId>(id: K): CapabilityDef<CapabilityInput<K>, CapabilityOutput<K>> {
  return CAPABILITIES[id];
}

/** N3's four, in the order the judge's build plan gives them (writing first). */
export const N3_CAPABILITIES = ["writing", "brief_decoder", "mock_jury", "research_partner"] as const satisfies readonly CapabilityId[];

/** Names in sentence case, one registry for the drawer, the AI log and the public "How AI was used". */
export const CAPABILITY_LABELS: Record<CapabilityId, string> = {
  brief_decoder: "Brief decoder",
  research_partner: "Research partner",
  provocations: "Provocations",
  range_critic: "Range critic",
  technical_checker: "Technical checker",
  writing: "Writing help",
  mock_jury: "Mock jury",
  palette_suggestions: "Palette suggestions",
};

export { briefDecoder, mockJury, mockJuryFeedback, paletteSuggestions, provocations, rangeCritic, researchPartner, technicalChecker, writing };
export type {
  BriefDecoderInput,
  BriefDecoderOutput,
  MockJuryInput,
  MockJuryOutput,
  ProvocationsInput,
  ProvocationsOutput,
  RangeCriticCapabilityInput,
  RangeCriticOutput,
  ResearchPartnerInput,
  ResearchPartnerOutput,
  TechnicalCheckerInput,
  TechnicalCheckerOutput,
  WritingInput,
  WritingOutput,
};
export type { MockJuryFeedbackInput, MockJuryFeedbackOutput } from "./mock-jury";
export { coversAnswerProblem, FEEDBACK_SUMMARY, isFeedbackSummary, juryOwnTexts, JURY_LEVEL_LABELS, MAX_FEEDBACK_TURNS } from "./mock-jury";
export { WRITING_TARGETS, WRITING_TONES, type WritingTarget } from "./writing";
export { datesWritten, writtenDate } from "./brief-decoder";
export { blocks, calendarDate, COMMON_RULES, jsonPart, MATERIAL, MAX_ITEMS_SENT, relevantItems, REQUEST, SOURCES, type BlockOptions } from "./shared";
export { redact, replacementFor, WITHHELD, withheldNamesSchema, withholdNames, type WithheldName } from "./withhold";

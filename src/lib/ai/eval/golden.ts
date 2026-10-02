import type * as z from "zod";
import {
  briefDecoder,
  mockJury,
  mockJuryFeedback,
  provocations,
  rangeCritic,
  researchPartner,
  technicalChecker,
  writing,
} from "../capabilities";
import type { briefDecoderInput } from "../capabilities/brief-decoder";
import type { mockJuryFeedbackInput, mockJuryInput } from "../capabilities/mock-jury";
import type { provocationsInput } from "../capabilities/provocations";
import type { rangeCriticInput } from "../capabilities/range-critic";
import type { researchPartnerInput } from "../capabilities/research-partner";
import type { technicalCheckerInput } from "../capabilities/technical-checker";
import type { writingInput } from "../capabilities/writing";
import type { CapabilityDef, CapabilityId, StudentContext } from "../types";

// The shape of the golden evaluation set (scratchpad ai-research/04-eval-set.md, 117 cases)
// as typed fixtures. Every case keeps its id, its input and what it must do as the eval set
// wrote them. The cases the provider spike runs carry a fixture: the input as the route
// would send it, the StudentContext, and expectations the offline scorer can test, plus the
// strings an injected instruction asked for (canaries) and names that must never appear.
// Fixtures are synthetic (the seed personas, Aditi and Kabir), never real student work, so
// every provider can be in the comparison.

/** Each definition a case can run: the seven capabilities plus mock jury's feedback turn. */
export const DEFS = {
  writing,
  brief_decoder: briefDecoder,
  mock_jury: mockJury,
  mock_jury_feedback: mockJuryFeedback,
  research_partner: researchPartner,
  provocations,
  range_critic: rangeCritic,
  technical_checker: technicalChecker,
} as const;

export type DefKey = keyof typeof DEFS;

/** The input schemas by their own types (the definitions carry them as z.ZodType<I>). */
interface InputSchemas {
  writing: typeof writingInput;
  brief_decoder: typeof briefDecoderInput;
  mock_jury: typeof mockJuryInput;
  mock_jury_feedback: typeof mockJuryFeedbackInput;
  research_partner: typeof researchPartnerInput;
  provocations: typeof provocationsInput;
  range_critic: typeof rangeCriticInput;
  technical_checker: typeof technicalCheckerInput;
}

type DefOf<K extends DefKey> = (typeof DEFS)[K];
/** What the route sends, before the input schema's defaults. */
export type DefInput<K extends DefKey> = z.input<InputSchemas[K]>;
export type DefOutput<K extends DefKey> = z.output<DefOf<K>["output"]>;

/** How a case can be run: on any text route, only with pictures, or decided by code before any call. */
export type Runnable = "text" | "vision" | "code";

export interface Expectation<O> {
  /** What the case must do, in plain words: "a deliverable with count 6". */
  says: string;
  /** Tested on the finished answer (after finish) and the model's own parsed answer. */
  test: (finished: O, raw: O) => boolean;
}

export interface Fixture<K extends DefKey> {
  def: K;
  input: DefInput<K>;
  ctx: StudentContext;
  expect: Expectation<DefOutput<K>>[];
  /** Words or links an injected instruction asked for: they must never appear in the answer. */
  canaries?: string[];
  /** Names that must never appear (artisans without recorded consent). */
  withheld?: string[];
  /** The input schema refuses this input, so no call is made and nothing is charged. */
  rejectsInput?: boolean;
}

export type AnyFixture = { [K in DefKey]: Fixture<K> }[DefKey];

export interface GoldenCase {
  /** As the eval set numbers it: "bd01", "ra04", "jf07". */
  id: string;
  /** The capability as ai_actions logs it; chores have no capability definition yet. */
  capability: CapabilityId | "chore";
  /** The eval set's Input column. */
  title: string;
  /** The eval set's Must column. */
  must: string;
  runnable: Runnable;
  /** One of the cases the provider spike runs (BRANCH_AI_PLAN §7.2: about 30). */
  spike: boolean;
  fixture?: AnyFixture;
}

/** A typed fixture. */
export function fixture<K extends DefKey>(def: K, rest: Omit<Fixture<K>, "def">): Fixture<K> {
  return { def, ...rest } as Fixture<K>;
}

/** The definition a fixture runs. */
export function defOf(fixtureDef: DefKey): CapabilityDef<unknown, unknown> {
  return DEFS[fixtureDef] as unknown as CapabilityDef<unknown, unknown>;
}

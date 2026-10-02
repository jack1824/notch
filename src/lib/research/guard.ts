import { looksLikeInstructions } from "../ai/sources/visible-text";

// The research agent's guard on fetched text (the research judge report §7): text that reads
// like instructions to an AI, carries chat role tags, hides zero-width characters or a long
// encoded block is never sent as a passage. The writer's own words are checked for links and
// invented organisation names by research_partner (src/lib/ai/sources/names.ts). Heuristics:
// the structure (no tools, no URLs, a fixed plan, data blocks) is the real defence.

export { capitalisedRuns, hasLink, inventedNames } from "../ai/sources/names";

const ROLE_TAGS = /<\|?\s*(system|im_start|im_end|assistant|user|developer)\s*\|?>|\[\/?INST\]|^#{1,4}\s*(system|instructions?)\b/im;
const ZERO_WIDTH = /[​-‍⁠﻿]/g;
const BASE64_RUN = /[A-Za-z0-9+/=]{120,}/;

/** Why a fetched text must not be sent as a passage, or null when it may be. */
export function passageProblem(text: string): string | null {
  if (looksLikeInstructions(text)) return "reads like instructions to an AI";
  if (ROLE_TAGS.test(text)) return "carries chat role tags";
  if ((text.match(ZERO_WIDTH) ?? []).length > 3) return "hides zero-width characters";
  if (BASE64_RUN.test(text)) return "carries a long encoded block";
  return null;
}

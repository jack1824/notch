// The Craft Cluster Documenter's engine (docs/BRANCH_AI_PLAN.md §4.5; docs/SCREENS.md §19;
// mockup docs/mockups/CraftDoc.dc.html). The UI calls craftTitle / craftMeta / craftContext for
// the header, CRAFT_SECTIONS for the tabs, stepNumber and shownOr (with PLACEHOLDER) for the
// steps, consentStatus and CONSENT_NOTE for the artisans, craftChecks / canPublish /
// checksSummary before "Add to portfolio as a chapter", and publicCraftDoc for every public
// read. The AI layer runs withoutInventions on any Assistant edit, and shows the student what
// assistantInventions took out.

export * from "./types";
export { MEANING_NOT_SHARED, PLACEHOLDER, bracketedPlaceholders, findPlaceholders, hasOwnText, isUnfilled, shownOr } from "./placeholders";
export { canPublish, checksSummary, craftChecks, errorsBySection, stepNumber } from "./checks";
export type { CheckLevel, CheckOptions, CraftCheck, CraftSection } from "./checks";
export {
  CONSENT_NOTE,
  CRAFT_SECTIONS,
  META_SEPARATOR,
  WRITING_NOTE,
  artisanCount,
  consentStatus,
  craftContext,
  craftMeta,
  craftTitle,
  publicCraftDoc,
  visitDate,
} from "./view";
export type { ConsentStatus, PublicArtisan, PublicCraftDoc } from "./view";
export { addStep, moveStep, newArtisan, newCraftDoc, newMotif, newStep } from "./edits";
export type { CraftDocIds } from "./edits";
export { assistantInventions, withoutInventions } from "./assistant";
export type { Invention, InventionReason } from "./assistant";
export { hiddenNameIn, hiddenNames } from "./names";
export type { HiddenName } from "./names";

import { FASHION_DESIGN_STAGES } from "./fashion-design";
import { GENERAL_STAGES } from "./general";
import { TEXTILE_DESIGN_STAGES } from "./textile-design";
import type { StageTemplate, TemplateKey } from "./types";

export type { CapabilityId, StageTemplate, TemplateKey, ToolId } from "./types";
export { FASHION_DESIGN_STAGES, GENERAL_STAGES, TEXTILE_DESIGN_STAGES };

// The disciplines a student can study (profiles.discipline, docs/DATA_MODEL.md). Notch builds
// for Fashion Design and Textile Design first; the other branches are listed so onboarding
// can show them as coming soon and so a stored key always has a label, and their projects use
// the general template until they get their own.

export interface Discipline {
  /** The stored key, e.g. "textile_design". */
  key: string;
  /** Sentence case, as the UI writes it: "Textile design". */
  label: string;
  /** The stage template new projects copy. */
  template: TemplateKey;
  /** Whether a student can choose it yet. */
  available: boolean;
}

export const DISCIPLINES: readonly Discipline[] = [
  { key: "fashion_design", label: "Fashion design", template: "fashion_design", available: true },
  { key: "textile_design", label: "Textile design", template: "textile_design", available: true },
  { key: "fashion_communication", label: "Fashion communication", template: "general", available: false },
  { key: "accessory_design", label: "Accessory design", template: "general", available: false },
  { key: "apparel_production", label: "Apparel production", template: "general", available: false },
  { key: "knitwear_design", label: "Knitwear design", template: "general", available: false },
  { key: "leather_design", label: "Leather design", template: "general", available: false },
  { key: "fashion_interiors", label: "Fashion interiors", template: "general", available: false },
];

/** profiles.discipline defaults to Fashion Design (docs/DATA_MODEL.md). */
export const DEFAULT_DISCIPLINE = "fashion_design";

const TEMPLATES: Record<TemplateKey, readonly StageTemplate[]> = {
  fashion_design: FASHION_DESIGN_STAGES,
  textile_design: TEXTILE_DESIGN_STAGES,
  general: GENERAL_STAGES,
};

export function disciplineOf(key: string): Discipline | undefined {
  return DISCIPLINES.find((discipline) => discipline.key === key);
}

/**
 * The label for a stored discipline key: "textile_design" → "Textile design". An unknown key
 * (a branch added later) is written out from the key itself.
 */
export function disciplineLabel(key: string): string {
  const known = disciplineOf(key);
  if (known) return known.label;
  const words = key.replace(/_/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The stage template a discipline's new projects copy (general for branches without one). */
export function templateFor(disciplineKey: string): readonly StageTemplate[] {
  return TEMPLATES[disciplineOf(disciplineKey)?.template ?? "general"];
}

export function templateStages(template: TemplateKey): readonly StageTemplate[] {
  return TEMPLATES[template];
}

/**
 * The template stage a project's stage was copied from, for its hint, starting checklist,
 * tools and palette role. A custom stage, or a key the template does not have, has none.
 */
export function templateStageOf(disciplineKey: string, stageKey: string): StageTemplate | undefined {
  return templateFor(disciplineKey).find((stage) => stage.key === stageKey);
}

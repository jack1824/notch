// Branch-aware stages (docs/BRANCH_AI_PLAN.md §3, milestone B0). Each discipline has a stage
// template; creating a project copies its template into project_stages rows, which the
// student can then rename, skip, reorder or add to.

/** Tools a stage can offer (the plan's tool ids). src/lib/tools.ts gives each a label and route. */
export type ToolId =
  | "research_boards"
  | "craft_documenter"
  | "croqui_library"
  | "range_planner"
  | "lineup"
  | "materials_tracker"
  | "fit_log"
  | "tech_pack"
  | "motif_tracer"
  | "repeat_maker"
  | "colorway_studio"
  | "weave_studio"
  | "sample_log"
  | "portfolio_generator"
  | "motion_ad"
  | "print_studio";

/** The AI studio assistant's capabilities (§7.2). Writing help is offered in every stage. */
export type CapabilityId =
  | "brief_decoder"
  | "research_partner"
  | "provocations"
  | "range_critic"
  | "technical_checker"
  | "writing"
  | "mock_jury";

export interface StageTemplate {
  /** The stage key, unique within the template; also the chapter anchor on the portfolio. */
  key: string;
  /** The stage name on the Workbench and the chapter name on the portfolio. */
  label: string;
  /** What the stage is for, shown while it has no summary of its own. Never claims work is done. */
  hint: string;
  /** The "Still needed" list the stage starts with. */
  defaultChecklist: readonly string[];
  tools: readonly ToolId[];
  assistant: readonly CapabilityId[];
  /** The stage that shows the project's named palette (a mood board stage). */
  showsPalette?: boolean;
}

/** Keys of the stage templates. `general` serves branches that do not have their own yet. */
export type TemplateKey = "fashion_design" | "textile_design" | "general";

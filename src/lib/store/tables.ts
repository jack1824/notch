import type { Colorway } from "../colorway/types";
import type { CraftDoc } from "../crafts/types";
import type { Material } from "../materials/types";
import type { PrintExport, PrintPartner } from "../print/types";
import type { Repeat } from "../repeat/types";
import type { Sample } from "../samples/types";
import type {
  AiAction,
  AppEvent,
  CalendarEntry,
  CraftSourceRow,
  FittingRow,
  GeneratedAsset,
  Item,
  Profile,
  Project,
  ProjectItem,
  ProjectStage,
  RangePlanRow,
  ResearchPlace,
  ResearchRun,
  TechPack,
} from "../types";
import type { WeaveDraft } from "../weave/types";

// The local store's tables: the same rows as docs/DATA_MODEL.md, keyed by table name, so the
// data layer can move to Supabase by swapping where it reads and writes (see ./db.ts). The
// toolkit tables use their engines' row types (src/lib/<engine>/types.ts), so the store and
// the engines agree; range_plans and fittings add owner_id.

export interface Tables {
  profiles: Profile[];
  projects: Project[];
  project_stages: ProjectStage[];
  items: Item[];
  project_items: ProjectItem[];
  tech_packs: TechPack[];
  generated_assets: GeneratedAsset[];
  events: AppEvent[];
  calendar_entries: CalendarEntry[];

  // Step 3 (N2–N6): the branch toolkits, Print Studio, the AI log and the research agent.
  repeats: Repeat[];
  colorways: Colorway[];
  weave_drafts: WeaveDraft[];
  samples: Sample[];
  craft_docs: CraftDoc[];
  range_plans: RangePlanRow[];
  materials: Material[];
  fittings: FittingRow[];
  print_partners: PrintPartner[];
  print_exports: PrintExport[];
  ai_actions: AiAction[];
  craft_sources: CraftSourceRow[];
  research_places: ResearchPlace[];
  research_runs: ResearchRun[];
}

export type TableName = keyof Tables;

/** The step 3 tables, in the order above: a store written before step 3 has none of them. */
export const STEP_3_TABLES = [
  "repeats",
  "colorways",
  "weave_drafts",
  "samples",
  "craft_docs",
  "range_plans",
  "materials",
  "fittings",
  "print_partners",
  "print_exports",
  "ai_actions",
  "craft_sources",
  "research_places",
  "research_runs",
] as const satisfies readonly TableName[];

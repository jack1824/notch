import type {
  AppEvent,
  CalendarEntry,
  GeneratedAsset,
  Item,
  Profile,
  Project,
  ProjectItem,
  ProjectStage,
  TechPack,
} from "../types";

// The local store's tables: the same rows as docs/DATA_MODEL.md, keyed by table name, so the
// data layer can move to Supabase by swapping where it reads and writes (see ./db.ts).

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
}

export type TableName = keyof Tables;

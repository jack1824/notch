import { branchChoices, comingSoonLabels, type BranchChoice } from "@/components/onboarding/choices";
import { disciplineLabel, templateFor } from "../disciplines";
import type { Tables } from "../store/tables";
import { workbenchHref } from "../studio-nav";
import type { Hex, PortfolioTheme, Profile, Project, UUID } from "../types";
import { studioSession } from "./session";

// Settings (round 3, N1; /studio/settings): the student's profile, branch, portfolio theme and
// each project's stages, for any student. Edits go through src/app/studio/settings/actions.ts
// (profile, branch, theme) and src/app/studio/stage-actions.ts (stages).

export interface SettingsProjectView {
  id: UUID;
  title: string;
  color: Hex;
  /** The project on the Workbench. */
  href: string;
  /** The Workbench with the stage editor open: "/studio/workbench/{id}?edit=stages". */
  editHref: string;
  /** ["Textile design stages", "8 stages", "1 skipped", "2 added"]: the parts that apply. */
  meta: string[];
}

export interface SettingsView {
  profile: {
    fullName: string;
    username: string;
    bio: string;
    year: string;
    city: string;
    contactEmail: string | null;
    instagram: string | null;
    linkedin: string | null;
    availableFrom: string | null;
  };
  /** The student's branch key ("textile_design"). */
  discipline: string;
  /** The branches a student can choose, as onboarding shows them. */
  choices: BranchChoice[];
  /** The branches still to come ("Fashion communication", ...). */
  comingSoon: string[];
  /** Each branch's stage names, in order: what a new project starts with. */
  templatePreview: Record<string, string[]>;
  theme: PortfolioTheme;
  portfolioHref: string;
  projects: { active: SettingsProjectView[]; finished: SettingsProjectView[] };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function projectView(t: Tables, project: Project): SettingsProjectView {
  const stages = t.project_stages.filter((stage) => stage.project_id === project.id);
  const skipped = stages.filter((stage) => stage.skipped_at !== null).length;
  const added = stages.filter((stage) => stage.is_custom).length;
  const meta = [`${disciplineLabel(project.discipline)} stages`, plural(stages.length, "stage", "stages")];
  if (skipped > 0) meta.push(`${skipped} skipped`);
  if (added > 0) meta.push(`${added} added`);
  const href = workbenchHref(project.id);
  return { id: project.id, title: project.title, color: project.color, href, editHref: `${href}?edit=stages`, meta };
}

export function settingsView(t: Tables, owner: Profile): SettingsView {
  const choices = branchChoices();
  const own = t.projects.filter((project) => project.owner_id === owner.id).sort((a, b) => a.sort_order - b.sort_order);
  return {
    profile: {
      fullName: owner.full_name,
      username: owner.username,
      bio: owner.bio,
      year: owner.year,
      city: owner.city,
      contactEmail: owner.contact_email,
      instagram: owner.instagram,
      linkedin: owner.linkedin,
      availableFrom: owner.available_from,
    },
    discipline: owner.discipline,
    choices,
    comingSoon: comingSoonLabels(),
    templatePreview: Object.fromEntries(choices.map((choice) => [choice.key, templateFor(choice.key).map((stage) => stage.label)])),
    theme: owner.portfolio_theme,
    portfolioHref: `/${owner.username}`,
    projects: {
      active: own.filter((project) => project.status === "active").map((project) => projectView(t, project)),
      finished: own.filter((project) => project.status === "archived").map((project) => projectView(t, project)),
    },
  };
}

export async function getSettings(): Promise<SettingsView> {
  const { t, owner } = await studioSession();
  return settingsView(t, owner);
}

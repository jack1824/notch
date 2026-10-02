import type { Metadata } from "next";
import { ComingSoon } from "@/components/studio/ComingSoon";
import { ActivateProject } from "@/components/studio/StudioAccent";
import { WeaveStudio } from "@/components/studio/toolkit/weave/WeaveStudio";
import { getWeaveStudio } from "@/lib/data/weave";

// The Weave Draft Studio (docs/SCREENS.md §18; docs/BRANCH_AI_PLAN.md §4.3;
// docs/mockups/WeaveStudio.dc.html). ?project= picks the project the drafts are kept on (it
// also becomes the Studio's active project) and ?draft= a saved draft, or "new" for a fresh one
// from the library; without them the studio opens the student's most recent draft
// (src/lib/data/weave.ts). A student with no project in progress is sent to start one.

export const metadata: Metadata = { title: "Weave Draft Studio" };

// Spelled out rather than PageProps<"/studio/tools/weave-studio">, so the page type-checks
// before Next regenerates its route types.
interface WeaveStudioPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function WeaveStudioPage({ searchParams }: WeaveStudioPageProps) {
  const query = await searchParams;
  const view = await getWeaveStudio({ projectId: first(query.project), draftId: first(query.draft) });
  if (!view) {
    return (
      <ComingSoon
        tool
        title="Weave Draft Studio"
        status="No project in progress"
        description="Weave drafts are kept on a project. Start a project on the Workbench first."
        action={{ label: "Create a project", href: "/studio/workbench?new=1" }}
      />
    );
  }

  return (
    <>
      <ActivateProject id={view.project.id} />
      {/* Keyed by project: another project opens with its own drafts. */}
      <WeaveStudio key={view.project.id} view={view} />
    </>
  );
}

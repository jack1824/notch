import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActivateProject } from "@/components/studio/StudioAccent";
import { TechPackBuilder } from "@/components/studio/tech-pack/TechPackBuilder";
import { TechnicalCheckPanel } from "@/components/studio/toolkit/techcheck/TechnicalCheckPanel";
import { cache } from "react";
import { getTechPack } from "@/lib/data/studio";

// The tech pack builder for one project (docs/SCREENS.md §10, TechPack.dc.html). A project
// without a tech pack gets the offer to start one. Edits save to the store as the student
// works (saveTechPack in src/app/studio/actions.ts). Under the builder, once there is a pack,
// the Assistant's technical check (TechnicalCheckPanel): Notch's checks of the pack as saved,
// explained, with what the rules miss. Any project of any branch can have a tech pack.

/** One lookup per request, shared by the metadata and the page. */
const loadView = cache(getTechPack);

export async function generateMetadata({ params }: PageProps<"/studio/tools/tech-pack/[projectId]">): Promise<Metadata> {
  const { projectId } = await params;
  const view = await loadView(projectId);
  // "Tech pack, Monsoon": the project title up to its first comma.
  return { title: view ? `Tech pack, ${view.project.title.split(",")[0].trim()}` : "Tech pack" };
}

export default async function TechPackPage({ params }: PageProps<"/studio/tools/tech-pack/[projectId]">) {
  const { projectId } = await params;
  const view = await loadView(projectId);
  if (!view) notFound();

  return (
    <>
      <ActivateProject id={view.project.id} />
      {/* Keyed by project: another project starts from its own pack. */}
      <TechPackBuilder key={view.project.id} view={view} />
      {view.techPack ? (
        <div className="px-4 pt-2 pb-24 sm:px-5 lg:px-7 lg:pb-10">
          <TechnicalCheckPanel
            key={view.project.id}
            projectId={view.project.id}
            subject="tech_pack"
            actionLabel="Check this tech pack"
            description="Notch checks the sizes, points of measure and grading, the bill of materials and the callouts, and any fitting measured against it. The Assistant explains each result and catches what the rules miss, such as notes that contradict a flat. It reads the pack as last saved."
            className="max-w-[760px]"
          />
        </div>
      ) : null}
    </>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActivateProject } from "@/components/studio/StudioAccent";
import { TechPackBuilder } from "@/components/studio/tech-pack/TechPackBuilder";
import { cache } from "react";
import { getTechPack } from "@/lib/data/studio";

// The tech pack builder for one project (docs/SCREENS.md §10, TechPack.dc.html). A project
// without a tech pack gets the offer to start one. Edits save to the store as the student
// works (saveTechPack in src/app/studio/actions.ts).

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
    </>
  );
}

import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActivateProject } from "@/components/studio/StudioAccent";
import { MaterialsTracker } from "@/components/studio/toolkit/materials/MaterialsTracker";
import { getMaterials } from "@/lib/data/materials";

// Fabric and trims for one project (docs/SCREENS.md §24; no mockup). A static route folder, so
// it wins over the coming-soon [tool] page beside it. A project that is not the student's is a
// 404. Edits save through ./actions.ts, which refresh the page.

// Spelled out rather than PageProps<...>, so the page type-checks before Next regenerates its
// route types.
interface MaterialsPageProps {
  params: Promise<{ projectId: string }>;
}

/** One lookup per request, shared by the metadata and the page. */
const loadView = cache(getMaterials);

export async function generateMetadata({ params }: MaterialsPageProps): Promise<Metadata> {
  const { projectId } = await params;
  const view = await loadView(projectId);
  // "Fabric and trims, Indigo workwear": the project title up to its first comma.
  return { title: view ? `Fabric and trims, ${view.project.title.split(",")[0].trim()}` : "Fabric and trims" };
}

export default async function MaterialsPage({ params }: MaterialsPageProps) {
  const { projectId } = await params;
  const view = await loadView(projectId);
  if (!view) notFound();

  return (
    <>
      <ActivateProject id={view.project.id} />
      {/* Keyed by project: another project starts from its own materials. */}
      <MaterialsTracker key={view.project.id} view={view} />
    </>
  );
}

import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActivateProject } from "@/components/studio/StudioAccent";
import { RangePlanner } from "@/components/studio/toolkit/range/RangePlanner";
import { getRangePlanner } from "@/lib/data/range";

// The Range Planner for one project (docs/SCREENS.md §23, RangePlanner.dc.html). A static
// route folder, so it wins over the coming-soon [tool] page beside it. A project that is not
// the student's is a 404. Edits save through ./actions.ts, which refresh the page.

// Spelled out rather than PageProps<...>, so the page type-checks before Next regenerates its
// route types.
interface RangePlannerPageProps {
  params: Promise<{ projectId: string }>;
}

/** One lookup per request, shared by the metadata and the page. */
const loadView = cache(getRangePlanner);

export async function generateMetadata({ params }: RangePlannerPageProps): Promise<Metadata> {
  const { projectId } = await params;
  const view = await loadView(projectId);
  // "Range Planner, Indigo workwear": the project title up to its first comma.
  return { title: view ? `Range Planner, ${view.project.title.split(",")[0].trim()}` : "Range Planner" };
}

export default async function RangePlannerPage({ params }: RangePlannerPageProps) {
  const { projectId } = await params;
  const view = await loadView(projectId);
  if (!view) notFound();

  return (
    <>
      <ActivateProject id={view.project.id} />
      {/* Keyed by project: another project starts from its own plan. */}
      <RangePlanner key={view.project.id} view={view} />
    </>
  );
}

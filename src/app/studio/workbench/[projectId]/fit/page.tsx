import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActivateProject } from "@/components/studio/StudioAccent";
import { FitLog } from "@/components/studio/toolkit/fit/FitLog";
import { getFitLog } from "@/lib/data/fit";

// The Fit Log for one project (docs/SCREENS.md §25, FitLog.dc.html). A static route folder, so
// it wins over the coming-soon [tool] page beside it. ?look=<n> opens a look; otherwise the one
// fitted last. A project that is not the student's is a 404. Edits save through ./actions.ts,
// which refresh the page.

// Spelled out rather than PageProps<...>, so the page type-checks before Next regenerates its
// route types.
interface FitLogPageProps {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** One lookup per request, shared by the metadata and the page. */
const loadView = cache(getFitLog);

export async function generateMetadata({ params, searchParams }: FitLogPageProps): Promise<Metadata> {
  const [{ projectId }, query] = await Promise.all([params, searchParams]);
  const view = await loadView(projectId, first(query.look) ?? null);
  // "Fit Log, Indigo workwear": the project title up to its first comma.
  return { title: view ? `Fit Log, ${view.project.title.split(",")[0].trim()}` : "Fit Log" };
}

export default async function FitLogPage({ params, searchParams }: FitLogPageProps) {
  const [{ projectId }, query] = await Promise.all([params, searchParams]);
  const view = await loadView(projectId, first(query.look) ?? null);
  if (!view) notFound();

  return (
    <>
      <ActivateProject id={view.project.id} />
      {/* Keyed by project: another project starts from its own looks. */}
      <FitLog key={view.project.id} view={view} />
    </>
  );
}

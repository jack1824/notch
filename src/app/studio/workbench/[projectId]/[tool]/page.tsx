import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComingSoon } from "@/components/studio/ComingSoon";
import { ActivateProject } from "@/components/studio/StudioAccent";
import { getWorkbenchProject } from "@/lib/data/studio";
import { projectToolComingSoon } from "@/lib/studio-nav";

// A project's tools that are not built yet (docs/SCREENS.md §21, §23, §27; projectToolComingSoon):
// /studio/workbench/<projectId>/boards (Research boards) and /lineup (Line-up); /mock-jury
// points to mock jury practice in the Assistant. The Range Planner, Fit Log and Fabric and trims are built at /range,
// /fit and /materials (static route folders, which win over this one). Each names its
// project over the title, says what the tool will do and when it arrives, and leads back to
// the project, which becomes the active one (the accent, and the sidebar's project tools).
// An unknown tool, or a project that is not the student's, is a 404.

// Spelled out rather than PageProps<"/studio/workbench/[projectId]/[tool]">, so the page
// type-checks before Next regenerates its route types.
interface ProjectToolPageProps {
  params: Promise<{ projectId: string; tool: string }>;
}

/** One lookup per request, shared by the metadata and the page. */
const loadView = cache(getWorkbenchProject);

export async function generateMetadata({ params }: ProjectToolPageProps): Promise<Metadata> {
  const { projectId, tool } = await params;
  const page = projectToolComingSoon(tool);
  const view = page ? await loadView(projectId) : null;
  if (!page || !view) return {};
  // "Range Planner, Indigo workwear": the project title up to its first comma.
  return { title: `${page.title}, ${view.project.title.split(",")[0].trim()}` };
}

export default async function ProjectToolComingSoonPage({ params }: ProjectToolPageProps) {
  const { projectId, tool } = await params;
  const page = projectToolComingSoon(tool);
  if (!page) notFound();
  const view = await loadView(projectId);
  if (!view) notFound();
  const { project } = view;
  // Mock jury opens the project on the stage that offers it (the final stage is always on).
  const stage = page.stage ? view.stages.find((candidate) => candidate.key === page.stage) : undefined;

  return (
    <>
      <ActivateProject id={project.id} />
      <ComingSoon
        title={page.title}
        description={page.description}
        arrives={page.arrives}
        status={page.status}
        tool
        project={{ title: project.title, href: project.href }}
        action={stage ? { label: `Open ${stage.label}`, href: `${project.href}?stage=${stage.key}` } : undefined}
      />
    </>
  );
}

import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComingSoon } from "@/components/studio/ComingSoon";
import { ActivateProject } from "@/components/studio/StudioAccent";
import { draftProjectView, getWorkbenchProject, type WorkbenchProjectView } from "@/lib/data/studio";
import { projectToolComingSoon } from "@/lib/studio-nav";

// A project's tools that are not built yet (docs/SCREENS.md §21, §23, §24, §25, §27):
// /studio/workbench/<projectId>/range (Range Planner), /fit (Fit Log), /materials (Fabric and
// trims), /boards (Research boards) and /mock-jury (Mock jury practice). Each names its
// project over the title, says what the tool will do and when it arrives, and leads back to
// the project, which becomes the active one (the accent, and the sidebar's project tools).
// A project just made with "New project" arrives as /studio/workbench/draft/<tool>?title=&color=.
// An unknown tool, or a project that is not the student's, is a 404.

type Query = Record<string, string | string[] | undefined>;

// Spelled out rather than PageProps<"/studio/workbench/[projectId]/[tool]">, so the page
// type-checks before Next regenerates its route types.
interface ProjectToolPageProps {
  params: Promise<{ projectId: string; tool: string }>;
  searchParams: Promise<Query>;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** One lookup per request, shared by the metadata and the page. */
const loadProject = cache(getWorkbenchProject);

async function loadView(projectId: string, query: Query): Promise<WorkbenchProjectView | null> {
  if (projectId !== "draft") return loadProject(projectId);
  // As the Workbench page reads a draft.
  const title = first(query.title)?.trim().replace(/\s+/g, " ").slice(0, 120) || "Untitled project";
  const color = first(query.color);
  return draftProjectView(title, `#${color && /^[0-9a-f]{6}$/i.test(color) ? color.toUpperCase() : "2E3A87"}`);
}

export async function generateMetadata({ params, searchParams }: ProjectToolPageProps): Promise<Metadata> {
  const { projectId, tool } = await params;
  const page = projectToolComingSoon(tool);
  const view = page ? await loadView(projectId, await searchParams) : null;
  if (!page || !view) return {};
  // "Range Planner, Indigo workwear": the project title up to its first comma.
  return { title: `${page.title}, ${view.project.title.split(",")[0].trim()}` };
}

export default async function ProjectToolComingSoonPage({ params, searchParams }: ProjectToolPageProps) {
  const { projectId, tool } = await params;
  const page = projectToolComingSoon(tool);
  if (!page) notFound();
  const view = await loadView(projectId, await searchParams);
  if (!view) notFound();
  const { project } = view;

  return (
    <>
      <ActivateProject id={project.id} color={project.color} title={project.id === "draft" ? project.title : undefined} />
      <ComingSoon
        title={page.title}
        description={page.description}
        arrives={page.arrives}
        tool
        project={{ title: project.title, href: project.href }}
      />
    </>
  );
}

import { cache, type CSSProperties } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActivateProject } from "@/components/studio/StudioAccent";
import { WorkbenchProject } from "@/components/studio/workbench/WorkbenchProject";
import { accentStyle } from "@/lib/color";
import {
  draftProjectView,
  getStudioShell,
  getWorkbenchProject,
  type WorkbenchProjectView,
} from "@/lib/data/studio";

// A Workbench project (docs/SCREENS.md §6, Workbench.dc.html): the stage track, the stage
// being worked on and the project's references, assets, materials and collaborators.
// /studio/workbench/draft?title=&color= is a project just made with "New project" (there are
// no project tables until M6). ?stage=<key> opens a stage other than the current one.

type Query = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** One lookup per request, shared by the metadata and the page. */
const loadProject = cache(getWorkbenchProject);

async function loadView(projectId: string, query: Query): Promise<WorkbenchProjectView | null> {
  if (projectId !== "draft") return loadProject(projectId);
  const title = first(query.title)?.trim().replace(/\s+/g, " ").slice(0, 120) || "Untitled project";
  const color = first(query.color);
  return draftProjectView(title, `#${color && /^[0-9a-f]{6}$/i.test(color) ? color.toUpperCase() : "2E3A87"}`);
}

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/studio/workbench/[projectId]">): Promise<Metadata> {
  const { projectId } = await params;
  const view = await loadView(projectId, await searchParams);
  return { title: view?.project.title ?? "Workbench" };
}

export default async function WorkbenchProjectPage({
  params,
  searchParams,
}: PageProps<"/studio/workbench/[projectId]">) {
  const { projectId } = await params;
  const query = await searchParams;
  const [view, shell] = await Promise.all([loadView(projectId, query), getStudioShell()]);
  if (!view) notFound();
  // The tools open the projects in progress, the ones the shell lists.
  const toolsOpen = shell.projects.some((project) => project.id === view.project.id);

  const stage = first(query.stage);
  const initialStage = view.stages.find((candidate) => candidate.key === stage)?.key ?? view.initialStage;

  return (
    <div
      // The project color is the accent here, for a draft too (the publish button, the
      // checklist ticks). The capture button floats over the bottom right from lg, so the
      // page ends 96px up until the right column takes that job at xl. A size container, so
      // the header can put the title and actions in one row only where both fit.
      style={accentStyle(view.project.color) as CSSProperties}
      className="@container flex flex-col gap-4.5 px-4 pt-5 pb-5 md:px-8 md:pt-6 lg:pb-24 xl:min-h-dvh xl:pb-6"
    >
      <ActivateProject id={view.project.id} color={view.project.color} />
      {/* Keyed by name and color too, so a second new project starts from a clean slate. */}
      <WorkbenchProject
        key={`${view.project.id}:${view.project.title}:${view.project.color}`}
        view={view}
        initialStage={initialStage}
        toolsOpen={toolsOpen}
        portfolioHref={shell.user.portfolioHref}
      />
    </div>
  );
}

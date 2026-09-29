import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlaceholderPage } from "@/components/dev/PlaceholderPage";
import { projects } from "@/lib/mock";

function findProject(projectId: string) {
  return projects.find((project) => project.id === projectId) ?? null;
}

export async function generateMetadata({
  params,
}: PageProps<"/studio/workbench/[projectId]">): Promise<Metadata> {
  const { projectId } = await params;
  return { title: findProject(projectId)?.title ?? "Workbench" };
}

export default async function WorkbenchProjectPage({
  params,
}: PageProps<"/studio/workbench/[projectId]">) {
  const { projectId } = await params;
  const project = findProject(projectId);
  if (!project) notFound();

  return (
    <PlaceholderPage
      title={project.title}
      summary="The stage track, the stage you are working on, and the references linked to this project."
      milestone="M3"
      mockup="Workbench.dc.html"
    />
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlaceholderPage } from "@/components/dev/PlaceholderPage";
import { projects, techPacks } from "@/lib/mock";

function findProject(projectId: string) {
  return projects.find((project) => project.id === projectId) ?? null;
}

export async function generateMetadata({
  params,
}: PageProps<"/studio/tools/tech-pack/[projectId]">): Promise<Metadata> {
  const { projectId } = await params;
  const project = findProject(projectId);
  return { title: project ? `Tech pack, ${project.title}` : "Tech pack builder" };
}

export default async function TechPackPage({
  params,
}: PageProps<"/studio/tools/tech-pack/[projectId]">) {
  const { projectId } = await params;
  const project = findProject(projectId);
  if (!project) notFound();

  const techPack = techPacks.find((pack) => pack.project_id === project.id);

  return (
    <PlaceholderPage
      title={techPack?.look_name ?? project.title}
      summary={`Flats, measurements and bill of materials for ${project.title}, exported the way factories expect.`}
      milestone="M3"
      mockup="TechPack.dc.html"
    />
  );
}

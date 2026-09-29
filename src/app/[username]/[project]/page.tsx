import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlaceholderPage } from "@/components/dev/PlaceholderPage";
import { aditi, projects } from "@/lib/mock";

function findPublishedProject(username: string, slug: string) {
  if (username !== aditi.username) return null;
  return (
    projects.find(
      (project) =>
        project.owner_id === aditi.id && project.slug === slug && project.published_at !== null,
    ) ?? null
  );
}

export async function generateMetadata({
  params,
}: PageProps<"/[username]/[project]">): Promise<Metadata> {
  const { username, project } = await params;
  return { title: findPublishedProject(username, project)?.title ?? "Project" };
}

export default async function ProjectPage({ params }: PageProps<"/[username]/[project]">) {
  const { username, project: slug } = await params;
  const project = findPublishedProject(username, slug);
  if (!project) notFound();

  return (
    <PlaceholderPage
      title={project.title}
      summary="The published project, chapter by chapter, from brief to final looks."
      milestone="M2"
      mockup="Portfolio.dc.html"
    />
  );
}

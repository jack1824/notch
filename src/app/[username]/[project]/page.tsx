import { cache } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";

import { ProjectPage } from "@/components/portfolio/ProjectPage";
import { getPublicAiLog } from "@/lib/ai-server/public-log";
import { getProjectPage } from "@/lib/data/public";
import { templateById } from "@/lib/templates";

// A published project, chapter by chapter (docs/SCREENS.md, 2; Portfolio.dc.html,
// MobilePortfolio.dc.html), in the project's portfolio template (ProjectPage). Published
// projects only; works signed out. The owner's preview of any project is ./preview.

/** One lookup per request, shared by the metadata, the viewport and the page. */
const loadProjectPage = cache(getProjectPage);

export async function generateMetadata({
  params,
}: PageProps<"/[username]/[project]">): Promise<Metadata> {
  const { username, project } = await params;
  const page = await loadProjectPage(username, project);
  if (!page) return {};
  return {
    title: `${page.project.title}, ${page.profile.full_name}`,
    description: page.project.description,
  };
}

// The browser bar takes the page's background: the template's, or on Editorial the
// portfolio's own, #FAFAF8 light and #15161C dark (tokens.css).
export async function generateViewport({
  params,
}: PageProps<"/[username]/[project]">): Promise<Viewport> {
  const { username, project } = await params;
  const page = await loadProjectPage(username, project);
  const template = page ? templateById(page.project.template) : null;
  if (template && template.id !== "editorial") return { themeColor: template.background };
  return { themeColor: page?.profile.portfolio_theme === "dark" ? "#15161c" : "#fafaf8" };
}

export default async function PublicProjectPage({ params }: PageProps<"/[username]/[project]">) {
  const { username, project: slug } = await params;
  const page = await loadProjectPage(username, slug);
  if (!page) notFound();
  // "How AI was used": null unless the student left it on (projects.show_ai_log) and the Assistant helped.
  const aiLog = await getPublicAiLog(username, slug);

  return <ProjectPage page={page} aiLog={aiLog} pdf={{ kind: "published", username: page.profile.username, slug }} />;
}

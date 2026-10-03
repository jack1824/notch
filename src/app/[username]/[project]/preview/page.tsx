import { cache } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";

import { PreviewBanner } from "@/components/portfolio/PreviewBanner";
import { ProjectPage } from "@/components/portfolio/ProjectPage";
import { foldPractice } from "@/lib/ai-server/log-fold";
import { publicAiLog, type PublicAiLogGroup } from "@/lib/data/ai-log";
import { currentStudentUsername } from "@/lib/data/persona";
import { getProjectPreview, type ProjectPageView } from "@/lib/data/public";
import { readTables } from "@/lib/store/db";
import { templateById } from "@/lib/templates";

// The owner's preview of a project page (docs/plans/round3/m6.md, B3): exactly what the
// public page shows, or would show once published, with the Studio's own files and a slim
// banner. Only the signed-in student (the persona cookie until M4) who owns the project sees
// it; anyone else gets the same 404 as a project that does not exist. Never indexed.

interface PreviewProps {
  params: Promise<{ username: string; project: string }>;
}

/** The preview for its owner, else null. One lookup per request (metadata and page). */
const loadPreview = cache(async (username: string, slug: string): Promise<ProjectPageView | null> => {
  if ((await currentStudentUsername()) !== username) return null;
  return getProjectPreview(username, slug);
});

/** "How AI was used" as it shows (or will show once published): the student's setting decides. */
async function previewAiLog(page: ProjectPageView): Promise<PublicAiLogGroup[] | null> {
  const t = await readTables();
  const project = t.projects.find((candidate) => candidate.id === page.project.id);
  if (!project) return null;
  const groups = publicAiLog(t, { ...project, published_at: project.published_at ?? "preview" });
  if (!groups) return null;
  const folded = groups
    .map((group) => ({ ...group, entries: foldPractice(group.entries, "oldest_first") }))
    .filter((group) => group.entries.length > 0);
  return folded.length > 0 ? folded : null;
}

export async function generateMetadata({ params }: PreviewProps): Promise<Metadata> {
  const { username, project } = await params;
  const page = await loadPreview(username, project);
  if (!page) return { robots: { index: false } };
  return { title: `Preview: ${page.project.title}`, robots: { index: false, follow: false } };
}

// The browser bar takes the page's background, as on the public page.
export async function generateViewport({ params }: PreviewProps): Promise<Viewport> {
  const { username, project } = await params;
  const page = await loadPreview(username, project);
  const template = page ? templateById(page.project.template) : null;
  if (template && template.id !== "editorial") return { themeColor: template.background };
  return { themeColor: page?.profile.portfolio_theme === "dark" ? "#15161c" : "#fafaf8" };
}

export default async function ProjectPreviewPage({ params }: PreviewProps) {
  const { username, project: slug } = await params;
  const page = await loadPreview(username, slug);
  if (!page) notFound();
  const aiLog = await previewAiLog(page);

  return (
    <ProjectPage
      page={page}
      aiLog={aiLog}
      pdf={{ kind: "owner", projectId: page.project.id, template: page.project.template }}
      banner={
        <PreviewBanner
          published={page.project.published}
          workbenchHref={`/studio/workbench/${page.project.id}`}
          liveHref={page.project.published ? page.project.href : null}
        />
      }
    />
  );
}

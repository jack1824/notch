import { cache } from "react";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";

import { AiLogSection } from "@/components/portfolio/AiLogSection";
import { Chapter } from "@/components/portfolio/Chapter";
import { ChapterNav } from "@/components/portfolio/ChapterNav";
import { MobileActionBar } from "@/components/portfolio/MobileActionBar";
import { PortfolioFooter } from "@/components/portfolio/PortfolioFooter";
import { PortfolioHeader } from "@/components/portfolio/PortfolioHeader";
import { PortfolioShell } from "@/components/portfolio/PortfolioShell";
import { ProjectCard } from "@/components/portfolio/ProjectCard";
import { ProjectHero } from "@/components/portfolio/ProjectHero";
import { getPublicAiLog } from "@/lib/ai-server/public-log";
import { getProjectPage } from "@/lib/data/public";

// A published project, chapter by chapter (docs/SCREENS.md, 2; Portfolio.dc.html,
// MobilePortfolio.dc.html): the student's header, the final garment with the title, the
// sticky chapter nav, the chapters that have content (brief to final looks), and the
// student's other published work. Published projects only; works signed out.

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

// The browser bar takes the portfolio background: #FAFAF8 light, #15161C dark (tokens.css).
export async function generateViewport({
  params,
}: PageProps<"/[username]/[project]">): Promise<Viewport> {
  const { username, project } = await params;
  const page = await loadProjectPage(username, project);
  return { themeColor: page?.profile.portfolio_theme === "dark" ? "#15161c" : "#fafaf8" };
}

export default async function ProjectPage({ params }: PageProps<"/[username]/[project]">) {
  const { username, project: slug } = await params;
  const page = await loadProjectPage(username, slug);
  if (!page) notFound();
  // "How AI was used": null unless the student left it on (projects.show_ai_log) and the Assistant helped.
  const aiLog = await getPublicAiLog(username, slug);

  const { profile, project, chapters, moreWork } = page;

  return (
    <PortfolioShell theme={profile.portfolio_theme}>
      <PortfolioHeader profile={profile} linkName />

      <main id="main" className="mx-auto w-full max-w-[1440px]">
        <ProjectHero project={project} />

        {chapters.length > 0 && (
          // The chapter nav sticks only while the chapters scroll by; "More work" is not a
          // chapter, so the nav leaves with the last one.
          <div>
            {/* A client component: pass only what it shows, not every chapter's content. */}
            <ChapterNav
              chapters={chapters.map(({ anchor, number, label }) => ({ anchor, number, label }))}
            />
            {chapters.map((chapter) => (
              <Chapter key={chapter.stage} chapter={chapter} />
            ))}
          </div>
        )}

        {aiLog ? <AiLogSection groups={aiLog} /> : null}

        {moreWork.length > 0 && (
          <section
            aria-labelledby="more-work-heading"
            className="mt-16 flex flex-col gap-6 px-5 md:mt-22 md:px-20"
          >
            <h2 id="more-work-heading" className="font-serif text-28 leading-[1.32] md:text-44">
              More work
            </h2>
            <ul className="grid grid-cols-1 gap-x-6 gap-y-10 md:grid-cols-3 md:gap-y-12">
              {moreWork.map((card) => (
                <li key={card.id} className="min-w-0">
                  <ProjectCard card={card} variant="tile" headingLevel="h3" />
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      <PortfolioFooter profile={profile} />
      <MobileActionBar profile={profile} />
    </PortfolioShell>
  );
}

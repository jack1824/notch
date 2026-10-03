import type { ReactNode } from "react";

import type { PublicAiLogGroup } from "@/lib/data/ai-log";
import type { ChapterView, CraftChapterView, ProjectPageView } from "@/lib/data/public";
import { templateById } from "@/lib/templates";

import { AiLogSection } from "./AiLogSection";
import { Chapter } from "./Chapter";
import { ChapterNav } from "./ChapterNav";
import { CraftChapter } from "./CraftChapter";
import { MobileActionBar } from "./MobileActionBar";
import { PortfolioFooter } from "./PortfolioFooter";
import { PortfolioHeader } from "./PortfolioHeader";
import { PortfolioShell } from "./PortfolioShell";
import { ProjectCard } from "./ProjectCard";
import { ProjectHero } from "./ProjectHero";
import type { PdfSource } from "./publicPdf";
import { chapterLayout } from "./template-look";

export interface ProjectPageProps {
  page: ProjectPageView;
  /** "How AI was used", or null when it does not show. */
  aiLog: PublicAiLogGroup[] | null;
  /** Where "Download PDF" takes the project's PDF from. */
  pdf: PdfSource;
  /** Above the page, inside its shell: the owner's preview banner. */
  banner?: ReactNode;
}

type Entry = { kind: "stage"; chapter: ChapterView; order: number } | { kind: "craft"; chapter: CraftChapterView; order: number };

/**
 * The chapters in page order: the project's stages by their numbers, each craft study right
 * after the stage it belongs to (its `after`), in the student's order.
 */
export function pageEntries(chapters: ChapterView[], crafts: CraftChapterView[]): Entry[] {
  const entries: Entry[] = [
    ...chapters.map((chapter, index) => ({ kind: "stage" as const, chapter, order: Number(chapter.number) || index + 1 })),
    ...crafts.map((chapter) => ({ kind: "craft" as const, chapter, order: chapter.after + 0.5 })),
  ];
  return entries.sort((a, b) => a.order - b.order);
}

/**
 * A project page (docs/SCREENS.md, 2; Portfolio.dc.html, MobilePortfolio.dc.html): the
 * student's header, the final garment with the title, the sticky chapter nav, the chapters
 * that have content (brief to final looks, with any craft study the student added after its
 * research), "How AI was used" when it shows, and the student's other published work. The
 * public page and the owner's preview both draw it, so the preview is exactly the page.
 *
 * The page wears the project's portfolio template (template-look.ts): Editorial is the
 * approved page in the student's own light or dark theme; any other template sets the page's
 * colors, heading face and size, and the side or line-up of its pictures.
 */
export function ProjectPage({ page, aiLog, pdf, banner }: ProjectPageProps) {
  const { profile, project, chapters, craftChapters, moreWork } = page;
  const template = templateById(project.template);
  const layout = chapterLayout(template);
  const paletteEdge = template.id === "editorial" ? undefined : template.background;
  const entries = pageEntries(chapters, craftChapters);

  return (
    <PortfolioShell theme={profile.portfolio_theme} template={template}>
      {banner}
      <PortfolioHeader profile={profile} linkName pdf={pdf} />

      <main id="main" className="mx-auto w-full max-w-[1440px]">
        <ProjectHero project={project} />

        {entries.length > 0 && (
          // The chapter nav sticks only while the chapters scroll by; "More work" is not a
          // chapter, so the nav leaves with the last one.
          <div>
            {/* A client component: pass only what it shows, not every chapter's content. */}
            <ChapterNav
              chapters={entries.map(({ chapter: { anchor, number, label } }) => ({ anchor, number, label }))}
            />
            {entries.map((entry) =>
              entry.kind === "stage" ? (
                <Chapter
                  key={entry.chapter.stage}
                  chapter={entry.chapter}
                  layout={layout}
                  paletteEdge={paletteEdge}
                  eagerSrc={project.hero.src}
                />
              ) : (
                <CraftChapter key={entry.chapter.id} chapter={entry.chapter} layout={layout} />
              ),
            )}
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
      <MobileActionBar profile={profile} pdf={pdf} />
    </PortfolioShell>
  );
}

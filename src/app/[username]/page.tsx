import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { MobileActionBar } from "@/components/portfolio/MobileActionBar";
import { PortfolioFooter } from "@/components/portfolio/PortfolioFooter";
import { PortfolioHeader } from "@/components/portfolio/PortfolioHeader";
import { PortfolioShell } from "@/components/portfolio/PortfolioShell";
import { ProjectCard } from "@/components/portfolio/ProjectCard";
import { getPortfolio } from "@/lib/data/public";
import { aboutFacts } from "@/lib/profile";
import { disciplineLabel } from "@/lib/disciplines";

// A student's public portfolio (docs/SCREENS.md, 2; Portfolio.dc.html, MobilePortfolio.dc.html):
// the name and bio, the first published project as the lead, the rest under "More work",
// a short About, and the contact footer. Published projects only (getPortfolio). With none
// published, visitors see only the header, an empty <main> (the skip link's target) and the
// footer; the owner's "Publish a project from your Workbench" message arrives with login in M4.

// Section headings: serif 44 on the mockup's `normal` line height (Portfolio.dc.html:112),
// which sets the space above and below them. Phones take 28, the chapter heading size, so
// "More work" and "About" never outrank the project titles (30) they sit under. In print
// they stay with what follows them.
const sectionHeading = "font-serif text-28 leading-[1.32] md:text-44 print:break-after-avoid";

// Metadata, viewport and page read the same portfolio; cache() makes that one read per request.
const loadPortfolio = cache(getPortfolio);

export async function generateMetadata({ params }: PageProps<"/[username]">): Promise<Metadata> {
  const { username } = await params;
  const portfolio = await loadPortfolio(username);
  if (!portfolio) return {};
  const { profile } = portfolio;
  return {
    title: profile.full_name,
    description: profile.bio.trim() || disciplineLabel(profile.discipline),
  };
}

// The browser bar takes the portfolio background: #FAFAF8 light, #15161C dark (tokens.css).
export async function generateViewport({ params }: PageProps<"/[username]">): Promise<Viewport> {
  const { username } = await params;
  const portfolio = await loadPortfolio(username);
  return { themeColor: portfolio?.profile.portfolio_theme === "dark" ? "#15161c" : "#fafaf8" };
}

export default async function PortfolioPage({ params }: PageProps<"/[username]">) {
  const { username } = await params;
  const portfolio = await loadPortfolio(username);
  if (!portfolio) notFound();

  const { profile, projects } = portfolio;
  const [lead, ...more] = projects;
  // The header already carries the bio, so About holds only the facts (and is left out,
  // with its header link, when there are too few to make a section: aboutFacts).
  const facts = aboutFacts(profile);

  return (
    <PortfolioShell theme={profile.portfolio_theme}>
      <PortfolioHeader profile={profile} sectionLinks={Boolean(lead)} />

      <main id="main" className="mx-auto w-full max-w-[1440px]">
        {lead && (
          <section id="work" aria-label="Work" className="scroll-mt-6 px-5 md:px-20">
            <ProjectCard card={lead} variant="lead" headingLevel="h2" />

            {more.length > 0 && (
              <div className="mt-16 flex flex-col gap-6 md:mt-22">
                <h2 className={sectionHeading}>More work</h2>
                <ul className="grid grid-cols-1 gap-x-6 gap-y-10 md:grid-cols-3 md:gap-y-12">
                  {more.map((card) => (
                    <li key={card.id} className="min-w-0">
                      <ProjectCard card={card} headingLevel="h3" />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {lead && facts.length > 0 && (
          <section
            id="about"
            aria-labelledby="about-heading"
            className="mt-16 flex scroll-mt-6 flex-col gap-6 px-5 md:mt-22 md:px-20"
          >
            <h2 id="about-heading" className={sectionHeading}>
              About
            </h2>
            <ul className="max-w-[540px] border-t border-line-soft text-16 print:break-inside-avoid">
              {facts.map((fact) => (
                <li key={fact} className="border-b border-line-soft py-3">
                  {fact}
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

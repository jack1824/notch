import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { MobileActionBar } from "@/components/portfolio/MobileActionBar";
import { PortfolioFooter } from "@/components/portfolio/PortfolioFooter";
import { PortfolioHeader } from "@/components/portfolio/PortfolioHeader";
import { PortfolioShell } from "@/components/portfolio/PortfolioShell";
import { ProjectCard } from "@/components/portfolio/ProjectCard";
import { getPortfolio } from "@/lib/data/public";
import type { Profile } from "@/lib/types";

// A student's public portfolio (docs/SCREENS.md, 2; Portfolio.dc.html, MobilePortfolio.dc.html):
// the name and bio, the first published project as the lead, the rest under "More work",
// a short About, and the contact footer. Published projects only (getPortfolio). With none
// published, visitors see only the header and the footer; the owner's "Publish a project
// from your Workbench" message arrives with login in M4.

// Section headings keep the mockup's `normal` line height for serif 44 (Portfolio.dc.html:112),
// which sets the space above and below them.

// Metadata, viewport and page read the same portfolio; cache() makes that one read per request.
const loadPortfolio = cache(getPortfolio);

export async function generateMetadata({ params }: PageProps<"/[username]">): Promise<Metadata> {
  const { username } = await params;
  const portfolio = await loadPortfolio(username);
  if (!portfolio) return {};
  const { profile } = portfolio;
  return {
    title: profile.full_name,
    description: profile.bio.trim() || profile.discipline,
  };
}

// The browser bar takes the portfolio background: #FAFAF8 light, #15161C dark (tokens.css).
export async function generateViewport({ params }: PageProps<"/[username]">): Promise<Viewport> {
  const { username } = await params;
  const portfolio = await loadPortfolio(username);
  return { themeColor: portfolio?.profile.portfolio_theme === "dark" ? "#15161c" : "#fafaf8" };
}

/** "Open to internships from January". Dates are ISO days, read in UTC so no zone shifts the month. */
function availability(date: string): string {
  const month = new Date(date).toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" });
  return `Open to internships from ${month}`;
}

/** The facts a profile has, in the order a reader looks for them. Empty fields are left out. */
function factsOf(profile: Profile): string[] {
  return [
    profile.discipline.trim(),
    profile.year.trim(),
    profile.city.trim() && `Based in ${profile.city.trim()}`,
    profile.available_from ? availability(profile.available_from) : "",
  ].filter(Boolean);
}

export default async function PortfolioPage({ params }: PageProps<"/[username]">) {
  const { username } = await params;
  const portfolio = await loadPortfolio(username);
  if (!portfolio) notFound();

  const { profile, projects } = portfolio;
  const [lead, ...more] = projects;
  const bio = profile.bio.trim();
  const facts = factsOf(profile);

  return (
    <PortfolioShell theme={profile.portfolio_theme}>
      <PortfolioHeader profile={profile} sectionLinks={Boolean(lead)} />

      {lead && (
        <main id="main" className="mx-auto w-full max-w-[1440px]">
          <section id="work" aria-label="Work" className="scroll-mt-6 px-5 md:px-20">
            <ProjectCard card={lead} variant="lead" headingLevel="h2" />

            {more.length > 0 && (
              <div className="mt-16 flex flex-col gap-6 md:mt-22">
                <h2 className="font-serif text-44 leading-[1.32]">More work</h2>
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

          <section
            id="about"
            aria-labelledby="about-heading"
            className="mt-16 scroll-mt-6 px-5 md:mt-22 md:px-20"
          >
            <h2 id="about-heading" className="font-serif text-44 leading-[1.32]">
              About
            </h2>
            {bio && (
              <p className="mt-6 max-w-[540px] text-18 text-ink-2">{bio}</p>
            )}
            {facts.length > 0 && (
              <ul className="mt-8 max-w-[540px] border-t border-line-soft text-16">
                {facts.map((fact) => (
                  <li key={fact} className="border-b border-line-soft py-3">
                    {fact}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      )}

      <PortfolioFooter profile={profile} />
      <MobileActionBar profile={profile} />
    </PortfolioShell>
  );
}

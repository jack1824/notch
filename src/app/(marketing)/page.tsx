import type { Metadata } from "next";
import { BrandBand } from "@/components/marketing/BrandBand";
import { GraduateShow } from "@/components/marketing/GraduateShow";
import { Hero } from "@/components/marketing/Hero";
import { SiteFooter } from "@/components/marketing/SiteFooter";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import { Steps } from "@/components/marketing/Steps";
import { ToolsGrid } from "@/components/marketing/ToolsGrid";
import { RulerDrawIn } from "@/components/ui/RulerDrawIn";
import { getShowcase } from "@/lib/data/public";

// The homepage (docs/mockups/Main.dc.html; docs/SCREENS.md, 1): header, hero, ruler,
// steps, graduate show, tools, the brand band and the footer. Content sits in 1440px with
// 64px margins (20px on phones); the tools and brand bands run full width.

export const metadata: Metadata = {
  // The title is the root default, "Notch".
  description:
    "Collect inspiration, build your projects, publish a portfolio that reads like an editorial, and get found by the brands hiring designers.",
};

export default async function HomePage() {
  const entries = await getShowcase();
  const feature = entries.at(0);

  return (
    <>
      <SiteHeader />
      <main id="main">
        {feature && <Hero feature={feature} />}
        <div className="mx-auto max-w-[1440px] px-5 md:px-16">
          <RulerDrawIn />
        </div>
        <Steps />
        <GraduateShow entries={entries} />
        <ToolsGrid />
        <BrandBand />
      </main>
      <SiteFooter />
    </>
  );
}

import type { Metadata, Viewport } from "next";
import { AssistantBand } from "@/components/landing/AssistantBand";
import { BranchTags } from "@/components/landing/BranchTags";
import { HeroSew } from "@/components/landing/HeroSew";
import { LandingCta } from "@/components/landing/LandingCta";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingNav } from "@/components/landing/LandingNav";
import { LandingRoot } from "@/components/landing/LandingRoot";
import { LoopSteps } from "@/components/landing/LoopSteps";
import { PrintBolt } from "@/components/landing/PrintBolt";
import { RepeatDemo } from "@/components/landing/RepeatDemo";
import { WeaveDemo } from "@/components/landing/WeaveDemo";

// The homepage (docs/LANDING.md; source of truth docs/mockups/landing.html): the sticky nav
// with its scroll tape, the hero whose pattern pieces sew into a dress, the loop, the branch
// hang tags, the Repeat Maker and Weave Draft demos, the Assistant band, Print Studio, the
// closing call to action and the footer. LandingRoot holds the page frame: body styles, the
// saved theme and Lenis smooth scrolling.

export const metadata: Metadata = {
  title: { absolute: "Notch, the studio for fashion and textile students" },
  description:
    "Collect inspiration, build your projects stage by stage, and publish a portfolio that shows your whole process.",
};

// The page follows the device's dark setting (docs/SCREENS.md, 1), so the browser bar does too.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eff0eb" },
    { media: "(prefers-color-scheme: dark)", color: "#15161c" },
  ],
};

export default function HomePage() {
  return (
    <LandingRoot>
      <LandingNav />
      <main id="top">
        <HeroSew />
        <LoopSteps />
        <BranchTags />
        <RepeatDemo />
        <WeaveDemo />
        <AssistantBand />
        <PrintBolt />
        <LandingCta />
      </main>
      <LandingFooter />
    </LandingRoot>
  );
}

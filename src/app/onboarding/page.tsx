import type { Metadata } from "next";
import { branchChoices, comingSoonLabels } from "@/components/onboarding/choices";
import { DisciplineStep } from "@/components/onboarding/DisciplineStep";
import { Logo } from "@/components/ui/Logo";

// Onboarding, the discipline step (docs/SCREENS.md §12; Onboarding.dc.html, v2). Outside the
// Studio shell: no sidebar or tab bar. On phones the column fills the screen as the mockup
// draws it, with Continue at the bottom; from md the same column sits centered on paper,
// about 440px wide, under the logo. Reached from /dev until the M4 onboarding links to it.

export const metadata: Metadata = {
  title: "Choose your branch",
  robots: { index: false, follow: false },
};

export default function OnboardingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="hidden h-16 shrink-0 items-center px-9 md:flex">
        <Logo size="app" />
      </header>
      <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col px-5 pt-7 pb-6 md:flex-none md:px-0 md:pt-16 md:pb-24 lg:pt-20">
        <DisciplineStep choices={branchChoices()} comingSoon={comingSoonLabels()} />
      </main>
    </div>
  );
}

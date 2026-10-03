import type { Metadata } from "next";
import { branchChoices, comingSoonLabels } from "@/components/onboarding/choices";
import { DisciplineStep } from "@/components/onboarding/DisciplineStep";
import { Logo } from "@/components/ui/Logo";
import { readTables } from "@/lib/store/db";
import { signedInStudent } from "./signed-in";

// Onboarding (docs/SCREENS.md §12; Onboarding.dc.html, v2; round 3, N1): the landing page's
// "Start your portfolio" opens it. Someone new gives their name and picks a branch, and lands
// in their own empty Studio; a signed-in student picks their branch again (DisciplineStep).
// ?new=1 starts as someone new even when a student is signed in. Outside the Studio shell: no
// sidebar or tab bar. On phones the column fills the screen as the mockup draws it, with
// Continue at the bottom; from md the same column sits centered on paper, about 440px wide,
// under the logo.

export const metadata: Metadata = {
  title: "Start your portfolio",
  robots: { index: false, follow: false },
};

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const [query, t] = await Promise.all([searchParams, readTables()]);
  const student = await signedInStudent(t);
  const startNew = query.new === "1";

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="hidden h-16 shrink-0 items-center px-9 md:flex">
        <Logo size="app" />
      </header>
      <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col px-5 pt-7 pb-6 md:flex-none md:px-0 md:pt-16 md:pb-24 lg:pt-20">
        <DisciplineStep
          // A new mode (or a new student) starts the form again.
          key={`${student?.username ?? ""}-${startNew}`}
          choices={branchChoices()}
          comingSoon={comingSoonLabels()}
          signedIn={student ? { fullName: student.full_name, discipline: student.discipline } : null}
          startNew={startNew}
        />
      </main>
    </div>
  );
}

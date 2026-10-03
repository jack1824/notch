import type { Metadata } from "next";
import { BranchSettings } from "@/components/studio/settings/BranchSettings";
import { ProfileSettings } from "@/components/studio/settings/ProfileSettings";
import { ProjectStagesList } from "@/components/studio/settings/ProjectStagesList";
import { ThemeSettings } from "@/components/studio/settings/ThemeSettings";
import { getSettings } from "@/lib/data/settings";

// Settings (round 3, N1; no mockup, built from DESIGN_SYSTEM): the signed-in student's
// profile (what their portfolio says about them and how to reach them), their branch, their
// portfolio's light or dark look, and each project's stages. Studio page padding and the
// Studio page title, then one column of panels at most 880px wide; the same column at 390,
// with full-width panels. Reached from the sidebar footer's icon, the phone "More" sheet and
// the command menu. Saves go through src/app/studio/settings/actions.ts; the shell refreshes,
// so the sidebar follows a new name or branch at once.

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const view = await getSettings();

  return (
    <div className="flex flex-col gap-5.5 px-4 py-5 lg:px-9 lg:pt-7 lg:pb-24">
      <h1 className="font-serif text-44">Settings</h1>
      <div className="flex w-full max-w-[880px] flex-col gap-4">
        <ProfileSettings profile={view.profile} portfolioHref={view.portfolioHref} />
        <BranchSettings
          discipline={view.discipline}
          choices={view.choices}
          comingSoon={view.comingSoon}
          templatePreview={view.templatePreview}
        />
        <ThemeSettings theme={view.theme} portfolioHref={view.portfolioHref} fullName={view.profile.fullName} />
        <ProjectStagesList projects={view.projects} />
      </div>
    </div>
  );
}

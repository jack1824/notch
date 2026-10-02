import type { Metadata } from "next";
import { ComingSoon } from "@/components/studio/ComingSoon";
import { MotionAdTool } from "@/components/studio/motion-ad/MotionAdTool";
import { ActivateProject } from "@/components/studio/StudioAccent";
import { getMotionAd } from "@/lib/data/studio";

// The 3D motion ad tool (docs/SCREENS.md §9, MotionAd.dc.html). ?project= picks the project
// (else the lead active one), which also becomes the Studio's active project. A student with
// no project in progress is sent to start one.

export const metadata: Metadata = { title: "3D motion ad" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function MotionAdPage({ searchParams }: PageProps<"/studio/tools/motion-ad">) {
  const { project } = await searchParams;
  const view = await getMotionAd(first(project));
  if (!view) {
    return (
      <ComingSoon
        tool
        title="3D motion ad"
        status="No project in progress"
        description="A motion ad starts from a project's final look. Start a project on the Workbench first."
        action={{ label: "Create a project", href: "/studio/workbench?new=1" }}
      />
    );
  }

  return (
    <>
      <ActivateProject id={view.project.id} />
      {/* Keyed by project: another project starts with its own text and photo. */}
      <MotionAdTool key={view.project.id} view={view} />
    </>
  );
}

import type { Metadata } from "next";
import { MotionAdTool } from "@/components/studio/motion-ad/MotionAdTool";
import { ActivateProject } from "@/components/studio/StudioAccent";
import { getMotionAd } from "@/lib/data/studio";

// The 3D motion ad tool (docs/SCREENS.md §9, MotionAd.dc.html). ?project= picks the project
// (else the lead active one), which also becomes the Studio's active project.

export const metadata: Metadata = { title: "3D motion ad" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function MotionAdPage({ searchParams }: PageProps<"/studio/tools/motion-ad">) {
  const { project } = await searchParams;
  const view = await getMotionAd(first(project));

  return (
    <>
      <ActivateProject id={view.project.id} />
      {/* Keyed by project: another project starts with its own text and photo. */}
      <MotionAdTool key={view.project.id} view={view} />
    </>
  );
}

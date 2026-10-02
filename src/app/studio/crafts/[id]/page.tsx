import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActivateProject } from "@/components/studio/StudioAccent";
import { CraftStudy } from "@/components/studio/toolkit/crafts/CraftStudy";
import { craftTitle } from "@/lib/crafts";
import { getCraftStudy } from "@/lib/data/crafts";

// One craft study (docs/SCREENS.md §19, "/studio/crafts/[id]"; docs/mockups/CraftDoc.dc.html).
// Its project becomes the Studio's active project. A study that is not the student's, or does
// not exist, is a 404, the same answer for both.

// Spelled out rather than PageProps<"/studio/crafts/[id]">, so the page type-checks before
// Next regenerates its route types.
interface CraftStudyPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: CraftStudyPageProps): Promise<Metadata> {
  const { id } = await params;
  const view = await getCraftStudy(id);
  return { title: view ? craftTitle(view.doc) : "Craft study" };
}

export default async function CraftStudyPage({ params }: CraftStudyPageProps) {
  const { id } = await params;
  const view = await getCraftStudy(id);
  if (!view) notFound();

  return (
    <>
      {view.project ? <ActivateProject id={view.project.id} /> : null}
      <CraftStudy key={view.doc.id} view={view} />
    </>
  );
}

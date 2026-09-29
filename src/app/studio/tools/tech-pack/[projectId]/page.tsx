import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActivateProject } from "@/components/studio/StudioAccent";
import { TechPackBuilder } from "@/components/studio/tech-pack/TechPackBuilder";
import { draftTechPackView, getTechPack, type TechPackView } from "@/lib/data/studio";

// The tech pack builder for one project (docs/SCREENS.md §10, TechPack.dc.html). A project
// without a tech pack gets the offer to start one. The pack is edited in client state until
// the tech_packs table exists (M6). A project just made with "New project" arrives as
// /studio/tools/tech-pack/draft?title=&color= and starts from an empty pack.

const HEX = /^[0-9a-f]{6}$/i;

async function loadView(
  projectId: string,
  searchParams: Record<string, string | string[] | undefined>,
): Promise<TechPackView | null> {
  if (projectId !== "draft") return getTechPack(projectId);
  const { title, color } = searchParams;
  const name = typeof title === "string" && title.trim() ? title.trim() : "Untitled project";
  const hex = typeof color === "string" && HEX.test(color) ? color : "2E3A87";
  return draftTechPackView(name, `#${hex.toUpperCase()}`);
}

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/studio/tools/tech-pack/[projectId]">): Promise<Metadata> {
  const { projectId } = await params;
  const view = await loadView(projectId, await searchParams);
  // "Tech pack, Monsoon": the project title up to its first comma.
  return { title: view ? `Tech pack, ${view.project.title.split(",")[0].trim()}` : "Tech pack" };
}

export default async function TechPackPage({
  params,
  searchParams,
}: PageProps<"/studio/tools/tech-pack/[projectId]">) {
  const { projectId } = await params;
  const view = await loadView(projectId, await searchParams);
  if (!view) notFound();

  return (
    <>
      <ActivateProject id={view.project.id} color={view.project.color} />
      {/* Keyed by project: another project starts from its own pack. */}
      <TechPackBuilder key={view.project.id} view={view} />
    </>
  );
}

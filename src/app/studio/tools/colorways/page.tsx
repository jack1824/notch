import type { Metadata } from "next";
import { ComingSoon } from "@/components/studio/ComingSoon";
import { ActivateProject } from "@/components/studio/StudioAccent";
import { ColorwayStudio } from "@/components/studio/toolkit/colorway/ColorwayStudio";
import { getColorwayStudio, repeatPrintId } from "@/lib/data/colorway";

// Colorway Studio (docs/SCREENS.md §16, docs/mockups/Colorways.dc.html). ?project= picks the
// project (else the first whose stages offer the studio), which also becomes the Studio's
// active project; ?print= picks the print ("repeat:<id>" or "item:<id>"), and ?repeat=<id>
// (the Repeat Maker's "Make colorways") opens on that repeat; ?empty=1 shows the state with
// nothing to recolor. A student with no project in progress is sent to start one.

export const metadata: Metadata = { title: "Colorway Studio" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

// Spelled out rather than PageProps<"/studio/tools/colorways">, so the page type-checks before
// Next regenerates its route types.
interface ColorwaysPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ColorwaysPage({ searchParams }: ColorwaysPageProps) {
  const params = await searchParams;
  const repeat = first(params.repeat);
  const view = await getColorwayStudio({
    projectId: first(params.project),
    printId: first(params.print) ?? (repeat ? repeatPrintId(repeat) : undefined),
  });
  if (!view) {
    return (
      <ComingSoon
        tool
        title="Colorway Studio"
        status="No project in progress"
        description="Colorways belong to a project. Start a project on the Workbench first."
        action={{ label: "Create a project", href: "/studio/workbench?new=1" }}
      />
    );
  }
  const shown = first(params.empty) === "1" ? { ...view, prints: [], printId: null, saved: [] } : view;

  return (
    <>
      <ActivateProject id={view.project.id} />
      {/* Keyed by project: another project starts with its own prints and palette. */}
      <ColorwayStudio key={view.project.id} view={shown} />
    </>
  );
}

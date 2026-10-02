import type { Metadata } from "next";
import { ActivateProject } from "@/components/studio/StudioAccent";
import { PrintStudio } from "@/components/studio/toolkit/print/PrintStudio";
import { getPrintStudio } from "@/lib/data/print";

// Print Studio (docs/SCREENS.md §26, docs/BRANCH_AI_PLAN.md §6, PrintStudio.dc.html).
// ?project= picks the project the exports belong to (else the first whose stages offer the
// tool, else the lead one); ?item= opens on one of the student's files, ?repeat= on a Repeat
// Maker tile ("Export for printing" sends both), ?preset= on a preset. It works without a
// project too: any file in the Swatchbook can be printed.

export const metadata: Metadata = { title: "Print Studio" };

// Spelled out rather than PageProps<"/studio/tools/print-studio">, so the page type-checks
// before Next regenerates its route types.
interface PrintStudioPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function PrintStudioPage({ searchParams }: PrintStudioPageProps) {
  const params = await searchParams;
  const view = await getPrintStudio({
    projectId: first(params.project),
    itemId: first(params.item),
    repeatId: first(params.repeat),
    preset: first(params.preset),
  });

  return (
    <>
      {view.project ? <ActivateProject id={view.project.id} /> : null}
      {/* Keyed by what was asked for: another project, file or preset starts fresh, while a
          save (which refreshes the page) keeps the tool as it is. */}
      <PrintStudio
        key={`${view.project?.id ?? ""}:${first(params.item) ?? ""}:${first(params.repeat) ?? ""}:${first(params.preset) ?? ""}`}
        view={view}
      />
    </>
  );
}

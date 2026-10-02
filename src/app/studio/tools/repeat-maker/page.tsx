import type { Metadata } from "next";
import { ComingSoon } from "@/components/studio/ComingSoon";
import { ActivateProject } from "@/components/studio/StudioAccent";
import { RepeatMakerHost } from "@/components/studio/toolkit/repeat/RepeatMakerHost";
import { getRepeatMaker } from "@/lib/data/repeat";

// The Repeat Maker (docs/SCREENS.md §15, docs/BRANCH_AI_PLAN.md §4.1, RepeatMaker.dc.html).
// ?project= picks the project (else the first whose stages offer the tool, else the lead
// one), which also becomes the Studio's active project; ?repeat= opens a saved repeat and
// ?new=1 a blank one, else the project's newest opens. A student with no project in progress
// is sent to start one.

export const metadata: Metadata = { title: "Repeat Maker" };

// Spelled out rather than PageProps<"/studio/tools/repeat-maker">, so the page type-checks
// before Next regenerates its route types.
interface RepeatMakerPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function RepeatMakerPage({ searchParams }: RepeatMakerPageProps) {
  const params = await searchParams;
  const repeatId = first(params.repeat) ?? null;
  const fresh = first(params.new) === "1";
  const view = await getRepeatMaker({ projectId: first(params.project), repeatId, fresh });
  if (!view) {
    return (
      <ComingSoon
        tool
        title="Repeat Maker"
        status="No project in progress"
        description="The Repeat Maker puts a motif from a project into repeat, at its real size. Start a project on the Workbench first."
        action={{ label: "Create a project", href: "/studio/workbench?new=1" }}
      />
    );
  }

  return (
    <>
      <ActivateProject id={view.project.id} />
      {/* Another project starts a fresh tool; so does another repeat (RepeatMakerHost), while
          a save (which refreshes the page and names the new repeat in the address) keeps the
          tool as it is. */}
      <RepeatMakerHost key={view.project.id} view={view} request={`${repeatId ?? ""}:${fresh ? "new" : ""}`} />
    </>
  );
}

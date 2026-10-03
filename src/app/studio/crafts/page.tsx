import type { Metadata } from "next";
import { ComingSoon } from "@/components/studio/ComingSoon";
import { CraftRow } from "@/components/studio/toolkit/crafts/CraftRow";
import { StartCraftStudy } from "@/components/studio/toolkit/crafts/StartCraftStudy";
import { Panel } from "@/components/ui/Panel";
import { getCraftList } from "@/lib/data/crafts";
import { CRAFT_LIMITS } from "@/lib/store/edits-toolkit";

// Craft studies, the list (docs/SCREENS.md §19, "/studio/crafts (list)"; no mockup of its own,
// so it takes the Workbench list's header and rows): each study with its check summary, and
// "Start a craft study". With none yet, the Swatchbook's empty pattern: the dotted canvas, one
// sentence, one action. A student with no project in progress is sent to start one first.
// ?project= (the link from a project's research stage) makes that project the one a new study
// joins, when it is one of the student's projects in progress.

export const metadata: Metadata = { title: "Craft studies" };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

// Spelled out rather than PageProps<"/studio/crafts">, so the page type-checks before Next
// regenerates its route types.
interface CraftStudiesPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function CraftStudiesPage({ searchParams }: CraftStudiesPageProps) {
  const [params, list] = await Promise.all([searchParams, getCraftList()]);
  const asked = first(params.project);
  const defaultProjectId = list.projects.some((project) => project.id === asked)
    ? (asked as string)
    : list.defaultProjectId;

  if (list.projects.length === 0 && list.rows.length === 0) {
    return (
      <ComingSoon
        tool
        title="Craft studies"
        status="No project in progress"
        description="A craft study belongs to a project's research. Start a project on the Workbench first."
        action={{ label: "Create a project", href: "/studio/workbench?new=1" }}
      />
    );
  }

  const start = (label?: string) =>
    list.projects.length > 0 ? (
      <StartCraftStudy
        key={defaultProjectId ?? "none"}
        projects={list.projects}
        defaultProjectId={defaultProjectId}
        label={label}
        maxLine={CRAFT_LIMITS.line}
      />
    ) : null;

  return (
    <div className="flex flex-col gap-6 px-4 py-5 md:px-8 md:py-6 lg:pb-12">
      <header className="flex flex-col items-start gap-4 md:flex-row md:items-end">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h1 className="font-serif text-34 leading-none md:text-44">Craft studies</h1>
          <p className="max-w-[620px] text-15 leading-normal text-ink-2">
            Your visits to craft clusters, written with the artisans: who they are and how they want to be credited, the
            process step by step, and the motifs in their words.
          </p>
        </div>
        {list.rows.length > 0 ? start() : null}
      </header>

      {list.rows.length > 0 ? (
        <Panel as="div" padding={22} gap={8}>
          <ul className="-m-2.5 flex flex-col gap-2">
            {list.rows.map((row) => (
              <CraftRow key={row.id} row={row} />
            ))}
          </ul>
        </Panel>
      ) : (
        <div className="flex min-h-[360px] items-center justify-center border border-line bg-canvas p-8 pattern-dots">
          <div className="flex max-w-[460px] flex-col items-center gap-5 text-center">
            <p className="text-18 leading-normal text-ink-2">
              Document your first craft cluster visit: the artisans, the process and the motifs, as they told it.
            </p>
            {start("Start your first craft study")}
          </div>
        </div>
      )}
    </div>
  );
}

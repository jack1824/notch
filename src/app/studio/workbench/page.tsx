import type { Metadata } from "next";
import { NewProjectSheet } from "@/components/studio/workbench/NewProjectSheet";
import { pickProjectColor } from "@/components/studio/workbench/project-colors";
import { ProjectListRow } from "@/components/studio/workbench/ProjectListRow";
import { Panel } from "@/components/ui/Panel";
import { getWorkbenchList } from "@/lib/data/studio";

// The Workbench list (docs/SCREENS.md §6; no mockup of its own, so it takes the Workbench
// header and the Today rows): projects in progress with their stage and tape, then finished
// ones, and "New project". ?new=1 opens "New project" straight away.

export const metadata: Metadata = { title: "Workbench" };

export default async function WorkbenchPage({ searchParams }: PageProps<"/studio/workbench">) {
  // Reading the query renders the page per request, so the sheet can read ?new=1 as it loads.
  await searchParams;
  const list = await getWorkbenchList();
  const usedColors = [...list.active, ...list.finished].map((project) => project.color);

  return (
    // The capture button floats over the bottom right from lg; the page ends 96px up.
    <div className="flex flex-col gap-6 px-4 py-5 md:px-8 md:py-6 lg:pb-24">
      {/* Wraps where the title and the button do not fit side by side (320px, or 400% zoom). */}
      <header className="flex flex-wrap items-center gap-4">
        <h1 className="flex-1 font-serif text-34 leading-none md:text-44">Workbench</h1>
        {/* The color ?new=1 opens on, picked here at random so the server and the browser agree. */}
        <NewProjectSheet usedColors={usedColors} initialColor={pickProjectColor(usedColors)} />
      </header>

      <section aria-labelledby="workbench-in-progress" className="flex flex-col gap-3">
        <h2 id="workbench-in-progress" className="text-18 leading-[1.3] font-semibold">
          In progress
        </h2>
        <Panel as="div" padding={22} gap={8}>
          {list.active.length > 0 ? (
            <ul className="-m-2.5 flex flex-col gap-2">
              {list.active.map((project) => (
                <ProjectListRow key={project.id} project={project} />
              ))}
            </ul>
          ) : (
            <p className="text-15 text-ink-2">
              Nothing in progress. Start a new project and take it from brief to final looks.
            </p>
          )}
        </Panel>
      </section>

      {list.finished.length > 0 ? (
        <section aria-labelledby="workbench-finished" className="flex flex-col gap-3">
          <h2 id="workbench-finished" className="text-18 leading-[1.3] font-semibold">
            Finished
          </h2>
          <Panel as="div" padding={22} gap={8}>
            <ul className="-m-2.5 flex flex-col gap-1">
              {list.finished.map((project) => (
                <ProjectListRow key={project.id} project={project} finished />
              ))}
            </ul>
          </Panel>
        </section>
      ) : null}
    </div>
  );
}

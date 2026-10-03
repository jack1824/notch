import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { MetaLine } from "@/components/studio/MetaLine";
import { needsEdge } from "@/components/studio/workbench/stage-state";
import { cx } from "@/lib/cx";
import type { SettingsProjectView, SettingsView } from "@/lib/data/settings";

// Settings, "Project stages" (round 3, N1 §1c): every project with its stages at a glance
// ("Textile design stages | 8 stages | 1 skipped | 2 added"), in progress first, then
// finished, each with "Edit stages", which opens the project's stage editor on the Workbench.
// Rows are at least 56px with a line between them. No projects yet: one sentence and "New
// project".

export interface ProjectStagesListProps {
  projects: SettingsView["projects"];
}

export function ProjectStagesList({ projects }: ProjectStagesListProps) {
  const empty = projects.active.length === 0 && projects.finished.length === 0;
  return (
    <Panel title="Project stages">
      <p className="-mt-1 text-14 text-ink-2">
        Rename, skip, reorder or add stages in each project. Your Workbench and your portfolio page follow.
      </p>
      {empty ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <p className="text-15 text-ink-2">No projects yet.</p>
          <Button asChild variant="outline" size="sm">
            <Link href="/studio/workbench?new=1">New project</Link>
          </Button>
        </div>
      ) : (
        <>
          <Group title="In progress" projects={projects.active} />
          <Group title="Finished" projects={projects.finished} />
        </>
      )}
    </Panel>
  );
}

function Group({ title, projects }: { title: string; projects: SettingsProjectView[] }) {
  if (projects.length === 0) return null;
  return (
    <div className="flex flex-col">
      <h3 className="pb-1.5 text-13 text-ink-2">{title}</h3>
      <ul>
        {projects.map((project) => (
          <li key={project.id} className="flex min-h-14 items-center gap-3 border-t border-line py-2">
            <span
              aria-hidden="true"
              className={cx("size-3.5 shrink-0", needsEdge(project.color) && "border border-line")}
              style={{ backgroundColor: project.color }}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              {/* The title truncates inside the link, so the 44px touch area is not clipped. */}
              <Link
                href={project.href}
                className="touch-target min-w-0 self-start text-15 font-semibold transition-colors hover:text-accent max-w-full"
              >
                <span className="block truncate">{project.title}</span>
              </Link>
              <MetaLine parts={project.meta} />
            </div>
            <Button asChild variant="outline" size="sm" className="shrink-0">
              <Link href={project.editHref} aria-label={`Edit stages of ${project.title}`}>
                Edit stages
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

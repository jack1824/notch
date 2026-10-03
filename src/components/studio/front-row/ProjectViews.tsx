import { Panel } from "@/components/ui/Panel";
import type { FrontRowView } from "@/lib/data/front-row";

// "Projects" (FrontRow.dc.html:75-80): views per published project, most viewed first, as a
// bar in the project's own color sized against the most viewed one.

export interface ProjectViewsProps {
  projects: FrontRowView["projects"];
  className?: string;
}

export function ProjectViews({ projects, className }: ProjectViewsProps) {
  const most = Math.max(1, ...projects.map((project) => project.views));

  return (
    <Panel title="Projects" titleSize={17} padding={20} gap={12} className={className}>
      {projects.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {projects.map((project) => (
            <li key={project.id} className="flex flex-col gap-1.5">
              <span className="flex justify-between gap-3 text-14">
                <span className="min-w-0">{project.title}</span>
                <span className="shrink-0 font-mono">
                  {project.views.toLocaleString("en-IN")}
                  <span className="sr-only">{project.views === 1 ? " view" : " views"}</span>
                </span>
              </span>
              {/* The student's color, kept in Windows high contrast so the bars still show. */}
              <span
                aria-hidden="true"
                className="h-2.5 forced-color-adjust-none"
                style={{ width: `${(project.views / most) * 100}%`, backgroundColor: project.color }}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-14 text-ink-2">Project pages show their views here after the first visit.</p>
      )}
    </Panel>
  );
}

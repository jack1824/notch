"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useId } from "react";
import { useStudioAccent } from "@/components/studio/StudioAccent";
import { ColorDot } from "@/components/ui/ColorDot";
import { Tape } from "@/components/ui/Tape";
import { cx } from "@/lib/cx";
import type { ProjectRowView } from "@/lib/data/studio";

// The rows of the "On the workbench" panel on Today and the palette strip under them
// (Studio.dc.html:40-57, script :121-149). Clicking a row makes its project the active one,
// so the Studio accent (capture button, notch mark, nav bar) switches to its color and the
// strip shows its palette. Double-click, or the "Open" link on the selected row, opens it on
// the Workbench. The selected row is the active project when it is one of these, else the
// first row, as the mockup highlights Monsoon while the accent is still indigo.

export interface TodayProjectsProps {
  /** Up to three active projects, in portfolio order (getToday). */
  projects: ProjectRowView[];
}

export function TodayProjects({ projects }: TodayProjectsProps) {
  const router = useRouter();
  const { activeProjectId, setActiveProjectId } = useStudioAccent();
  const paletteId = useId();

  if (projects.length === 0) {
    return (
      <p className="text-15 text-ink-2">
        Nothing on the workbench yet.{" "}
        <Link
          href="/studio/workbench?new=1"
          className="font-semibold text-indigo transition-colors hover:text-indigo-hover"
        >
          Create a project
        </Link>
      </p>
    );
  }

  const selected = projects.find((project) => project.id === activeProjectId) ?? projects[0];

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-4">
        {projects.map((project) => (
          <ProjectRow
            key={project.id}
            project={project}
            selected={project.id === selected.id}
            onSelect={() => setActiveProjectId(project.id)}
            onOpen={() => router.push(project.href)}
          />
        ))}
      </ul>

      {selected.palette.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 pt-1">
          <span id={paletteId} className="text-13 text-ink-2">
            Palette of {selected.title}
          </span>
          {/* 10px between the squares as drawn; 16px on touch screens so their 44px tap
              areas do not overlap (ColorDot). */}
          <ul aria-labelledby={paletteId} className="flex items-center gap-2.5 pointer-coarse:gap-4">
            {selected.palette.map((color) => (
              <li key={`${color.hex}-${color.name}`} className="flex">
                <ColorDot
                  shape="square"
                  name={color.name}
                  hex={color.hex}
                  aria-label={`Filter by ${color.name}`}
                  onClick={() =>
                    router.push(`/studio/swatchbook?color=${color.hex.replace(/^#/, "")}`)
                  }
                />
              </li>
            ))}
          </ul>
          <span className="text-13 text-chalk">Tap a color to filter everything</span>
        </div>
      ) : null}
    </div>
  );
}

interface ProjectRowProps {
  project: ProjectRowView;
  selected: boolean;
  onSelect: () => void;
  onOpen: () => void;
}

function ProjectRow({ project, selected, onSelect, onOpen }: ProjectRowProps) {
  const descriptionId = useId();
  const percent = Math.round(project.progress * 100);

  return (
    <li className="relative">
      {/* A button's content is presentational to assistive tech, so the row names itself
          (title and stage) and describes the rest (progress and meta) in words. */}
      <button
        type="button"
        aria-pressed={selected}
        aria-label={`${project.title}, ${project.stageText}`}
        aria-describedby={descriptionId}
        onClick={onSelect}
        onDoubleClick={onOpen}
        className={cx(
          "flex w-full cursor-pointer items-center gap-3.5 border p-2.5 text-left transition-colors",
          selected ? "border-ink bg-paper" : "border-transparent hover:border-line",
        )}
      >
        <span
          aria-hidden="true"
          className="size-12 shrink-0 forced-color-adjust-none sm:size-14"
          style={{ backgroundColor: project.color }}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="text-16 leading-[1.3] font-semibold text-ink">{project.title}</span>
            <span className="text-13 leading-[1.3] text-ink-2">{project.stageText}</span>
          </span>
          <Tape size="sm" value={project.progress} label={`${project.title} progress`} />
          {/* Room on the right for the "Open" link, which sits over this line's end. */}
          <span className="pr-12 font-mono text-12 leading-[1.3] text-chalk">
            <MetaLine parts={project.meta} />
          </span>
        </span>
        <span id={descriptionId} className="sr-only">
          {[`${percent}% done`, ...project.meta].join(", ")}
        </span>
      </button>

      {/* A sibling of the row button, never inside it, placed over the meta line's end. */}
      {selected ? (
        <Link
          href={project.href}
          className="touch-target absolute right-2.5 bottom-2.5 text-14 leading-[1.3] font-semibold text-indigo transition-colors hover:text-indigo-hover"
        >
          Open<span className="sr-only"> {project.title}</span>
        </Link>
      ) : null}
    </li>
  );
}

/**
 * "42 references  |  6 looks  |  due Oct 14", with the double spaces kept. On a narrow row it
 * wraps only after a separator, never inside a part.
 */
function MetaLine({ parts }: { parts: string[] }) {
  return parts.map((part, index) => {
    const last = index === parts.length - 1;
    return (
      <Fragment key={index}>
        <span className="whitespace-pre">{last ? part : `${part}  |`}</span>
        {last ? null : <span className="whitespace-pre-wrap">{"  "}</span>}
      </Fragment>
    );
  });
}

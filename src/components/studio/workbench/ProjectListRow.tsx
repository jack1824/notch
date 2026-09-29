import Link from "next/link";
import { Fragment, useId } from "react";
import { Tag } from "@/components/ui/Chip";
import { Tape } from "@/components/ui/Tape";
import { cx } from "@/lib/cx";
import type { ProjectRowView } from "@/lib/data/studio";

// A project on the Workbench list, built from the Today rows (Studio.dc.html:40-48) at the
// list's larger size: the whole row links to the project. In progress: a 72px color tile,
// the title (18, 600), the stage, the tape and the mono meta. Finished: a 48px tile and the
// title (16, 600), no tape.

export interface ProjectListRowProps {
  project: ProjectRowView;
  finished?: boolean;
}

const ROW = "flex items-center border border-transparent p-2.5 transition-colors hover:border-line hover:bg-paper";

function PublishedTag({ published }: { published: boolean }) {
  return published ? <Tag variant="outline">Published</Tag> : null;
}

export function ProjectListRow({ project, finished = false }: ProjectListRowProps) {
  const descriptionId = useId();

  if (finished) {
    return (
      <li>
        <Link href={project.href} className={cx(ROW, "gap-3.5")}>
          <span
            aria-hidden="true"
            className="size-12 shrink-0 forced-color-adjust-none"
            style={{ backgroundColor: project.color }}
          />
          <span className="min-w-0 flex-1 text-16 leading-[1.3] font-semibold text-ink">{project.title}</span>
          <PublishedTag published={project.published} />
        </Link>
      </li>
    );
  }

  const percent = Math.round(project.progress * 100);

  return (
    <li>
      {/* Named by the title and stage; the progress and meta are read as its description. */}
      <Link
        href={project.href}
        aria-label={`${project.title}, ${project.stageText}`}
        aria-describedby={descriptionId}
        className={cx(ROW, "gap-4")}
      >
        <span
          aria-hidden="true"
          className="size-14 shrink-0 forced-color-adjust-none sm:size-18"
          style={{ backgroundColor: project.color }}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="text-18 leading-[1.3] font-semibold text-ink">{project.title}</span>
              <PublishedTag published={project.published} />
            </span>
            <span className="text-14 leading-[1.3] text-ink-2">{project.stageText}</span>
          </span>
          <Tape size="sm" value={project.progress} label={`${project.title} progress`} />
          <span className="font-mono text-12 leading-[1.3] text-chalk">
            <MetaLine parts={project.meta} />
          </span>
        </span>
        <span id={descriptionId} className="sr-only">
          {[project.published ? "Published" : null, `${percent}% done`, ...project.meta]
            .filter(Boolean)
            .join(", ")}
        </span>
      </Link>
    </li>
  );
}

/**
 * "5 references  |  6 looks  |  due Oct 14", with the double spaces kept. On a narrow row it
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

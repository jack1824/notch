import type { ComponentProps } from "react";
import { Check } from "lucide-react";

import { cx } from "@/lib/cx";
import type { ProjectPageView } from "@/lib/data/public";

import { Picture } from "./Picture";

export interface ProjectHeroProps extends Omit<ComponentProps<"header">, "children"> {
  project: ProjectPageView["project"];
  /** Id for the title, so a section can be labelled by it. Default "project-title". */
  titleId?: string;
}

/**
 * The top of a project page (Portfolio.dc.html:34-49, MobilePortfolio.dc.html:24-30): the
 * final garment full width, 720px tall (380 on phones), then the title in serif 60 (30 on
 * phones) with the one-line description, and "Process verified by faculty" on the right when
 * faculty verified the process. The title is an h2: the student's name above it is the
 * page's h1 (PortfolioHeader).
 *
 * The same composition as the portfolio's lead ProjectCard, so moving from the portfolio to
 * the project keeps the picture and the title where they were.
 */
export function ProjectHero({ project, titleId = "project-title", className, ...props }: ProjectHeroProps) {
  return (
    <header
      {...props}
      className={cx("flex flex-col gap-3.5 px-5 md:gap-5 md:px-20", className)}
    >
      <Picture picture={project.hero} strokeWidth={0.7} eager className="h-[380px] md:h-[720px]" />
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between md:gap-10 md:pt-3">
        <div className="flex min-w-0 flex-col gap-1 md:gap-2">
          <h2 id={titleId} className="font-serif text-30 leading-[1.05] md:text-60 md:leading-none">
            {project.title}
          </h2>
          {project.description && (
            <p className="max-w-[720px] text-14 text-ink-2 md:text-16 md:leading-[normal]">{project.description}</p>
          )}
        </div>
        {project.verified && (
          <p className="inline-flex shrink-0 items-center gap-2 text-14 font-semibold text-indigo">
            <Check size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
            Process verified by faculty
          </p>
        )}
      </div>
    </header>
  );
}

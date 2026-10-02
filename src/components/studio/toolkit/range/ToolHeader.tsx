import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

// The header of a project's tool (RangePlanner.dc.html:26-33, FitLog.dc.html:24-31): the
// project and its stage over the tool title, the tool's actions on the right. The project's
// name links back to its Workbench page, as the tech pack builder's does. Padding 22 28 16 from
// lg; on phones the actions wrap under the title. Shared by the Range Planner, the Fit Log and
// Fabric and trims.

export interface ToolHeaderProps {
  title: string;
  project: { title: string; href: string; stageLine: string | null };
  /** The tool's buttons, right of the title from lg. */
  actions?: ReactNode;
  /** A save line ("Saving", "Saved") beside the actions. */
  status?: ReactNode;
  /** A 1px line under the header (FitLog.dc.html:26). */
  ruled?: boolean;
  className?: string;
}

export function ToolHeader({ title, project, actions, status, ruled = false, className }: ToolHeaderProps) {
  return (
    <header
      className={cx(
        "flex flex-col gap-4 px-4 pt-5 pb-4 sm:px-5 lg:flex-row lg:items-center lg:gap-3 lg:px-7 lg:pt-5.5",
        ruled && "border-b border-line",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-13 leading-[1.4] text-ink-2">
          <Link href={project.href} className="truncate transition-colors hover:text-ink hover:underline touch-target">
            {project.title}
          </Link>
          {project.stageLine ? (
            <>
              <span aria-hidden="true">|</span>
              <span>{project.stageLine}</span>
            </>
          ) : null}
        </p>
        <h1 className="font-serif text-34 leading-none md:text-40">{title}</h1>
      </div>
      {status || actions ? (
        <div className="flex flex-wrap items-center gap-3">
          {status}
          {actions}
        </div>
      ) : null}
    </header>
  );
}

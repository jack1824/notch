"use client";

import { BookPlus, BookX } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Button } from "@/components/ui/Button";
import { accentStyle } from "@/lib/color";
import { cx } from "@/lib/cx";
import type { CraftStudyView } from "@/lib/data/crafts";
import { portfolioLines } from "./model";

// "Add to my portfolio page" / "Take off my portfolio page" (craft_docs.added_to_portfolio),
// with where the study stands in plain words: shown on the project's page, or what stops it
// (the checks, an unpublished project). Adding waits for the checks to pass; taking it off
// always works. Drawn in the study's right column and in the chapter preview sheet, so `id`
// keeps each copy's description its own. The accent is the study's project's color, set here
// as the sheet renders outside the Studio's accent.

export interface PortfolioToggleProps {
  id: string;
  added: boolean;
  /** The change is on its way to the server. */
  busy: boolean;
  /** The study passes the publish checks. */
  ready: boolean;
  project: CraftStudyView["project"];
  consented: number;
  onChange: (added: boolean) => void;
  /** Also show the link to preview an unpublished page, or to see the published one. */
  links?: boolean;
  className?: string;
}

const LINK = "touch-target self-start text-14 font-semibold text-accent transition-colors hover:text-accent-hover";

export function PortfolioToggle({
  id,
  added,
  busy,
  ready,
  project,
  consented,
  onChange,
  links = false,
  className,
}: PortfolioToggleProps) {
  const title = project?.title.split(",")[0] ?? "";
  const lines = portfolioLines({
    added,
    ready,
    project: project ? { title, published: project.published } : null,
    consented,
  });
  const describedBy = `${id}-status`;
  const shown = added && ready && project?.published;

  return (
    <div
      className={cx("flex flex-col gap-2", className)}
      style={project ? (accentStyle(project.color) as CSSProperties) : undefined}
    >
      <div id={describedBy} role="status" className="flex flex-col gap-1 text-14 leading-normal text-ink-2">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      {project ? (
        <Button
          variant={added ? "outline" : "accent"}
          size="md"
          icon={added ? BookX : BookPlus}
          className="self-start"
          aria-describedby={describedBy}
          aria-disabled={busy || (!added && !ready) || undefined}
          onClick={() => onChange(!added)}
        >
          {added ? "Take off my portfolio page" : "Add to my portfolio page"}
        </Button>
      ) : null}
      {links && project && added && ready ? (
        shown ? (
          <Link href={project.publicHref} className={LINK}>
            See it on your page
          </Link>
        ) : (
          <Link href={`${project.publicHref}/preview`} className={LINK}>
            Preview the page before you publish
          </Link>
        )
      ) : null}
    </div>
  );
}

"use client";

import { useId, type MouseEvent } from "react";
import { Chip } from "@/components/ui/Chip";
import { ColorDot } from "@/components/ui/ColorDot";
import { Select } from "@/components/ui/Field";
import { cx } from "@/lib/cx";
import { ALL_TECHNIQUES, type Option, type SampleTechnique } from "@/lib/samples";
import type { ColorCluster } from "@/lib/swatchbook";
import type { UUID } from "@/lib/types";

// The Sample Log's filter row (SampleLog.dc.html:37-42): "All techniques" and a chip per
// technique in use, a divider, the fibre chips, then what the plan adds (docs/SCREENS.md §17:
// "filters by technique, fibre, color and project, like the Swatchbook's filter row"): the
// photos' color dots and a project select, and the count on the right. The options and the
// count come from the engine (techniqueOptions, fibreOptions, projectOptions,
// sampleCountLabel); the status line names the chosen colors in words.
//
// From lg one row that wraps; below it the chips scroll sideways edge to edge, and the colors,
// the project and the count sit on their own lines.

/** The project select's value for "every project". */
export const ALL_PROJECTS = "all";
/** The project select's value for samples with no project. */
export const NO_PROJECT = "none";

export interface SampleFiltersProps {
  techniques: readonly Option<SampleTechnique>[];
  fibres: readonly Option<string>[];
  clusters: readonly ColorCluster[];
  projects: readonly Option<UUID | null>[];
  activeTechniques: readonly SampleTechnique[];
  activeFibres: readonly string[];
  activeColorIds: readonly string[];
  /** ALL_PROJECTS, NO_PROJECT or a project id. */
  project: string;
  /** "86 samples", "2 of 86 samples". */
  countLabel: string;
  shown: number;
  onAllTechniques: () => void;
  onToggleTechnique: (technique: SampleTechnique) => void;
  onToggleFibre: (fibre: string) => void;
  onToggleColor: (id: string) => void;
  onProject: (value: string) => void;
  onClear: () => void;
  className?: string;
}

export function SampleFilters({
  techniques,
  fibres,
  clusters,
  projects,
  activeTechniques,
  activeFibres,
  activeColorIds,
  project,
  countLabel,
  shown,
  onAllTechniques,
  onToggleTechnique,
  onToggleFibre,
  onToggleColor,
  onProject,
  onClear,
  className,
}: SampleFiltersProps) {
  const colorLabelId = useId();
  const anyActive = activeTechniques.length + activeFibres.length + activeColorIds.length > 0 || project !== ALL_PROJECTS;
  const colorNames = clusters
    .filter((cluster) => activeColorIds.includes(cluster.id))
    .map((cluster) => cluster.name)
    .join(", ");

  function onDot(event: MouseEvent<HTMLButtonElement>, id: string) {
    // iOS Safari does not focus a tapped button, so its name label would never show there.
    if (window.matchMedia("(pointer: coarse)").matches) event.currentTarget.focus();
    onToggleColor(id);
  }

  return (
    <div
      className={cx(
        "flex flex-col border-b border-line px-4 pb-1 sm:px-7 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-2 lg:gap-y-2.5 lg:pb-3.5",
        className,
      )}
    >
      <div className="-mx-4 flex overflow-x-auto px-4 py-2 sm:-mx-7 sm:px-7 lg:contents">
        <div role="group" aria-label="Techniques and fibres" className="flex shrink-0 items-center gap-4 lg:contents">
          <Chip pressed={activeTechniques.length === 0} onPressedChange={onAllTechniques}>
            {ALL_TECHNIQUES}
          </Chip>
          {techniques.map((option) => (
            <Chip
              key={option.value}
              pressed={activeTechniques.includes(option.value)}
              onPressedChange={() => onToggleTechnique(option.value)}
            >
              {option.label}
            </Chip>
          ))}
          {fibres.length > 0 ? <span aria-hidden="true" className="mx-1.5 h-6 w-px shrink-0 bg-line" /> : null}
          {fibres.map((option) => (
            <Chip
              key={option.value}
              pressed={activeFibres.includes(option.value)}
              onPressedChange={() => onToggleFibre(option.value)}
            >
              {option.label}
            </Chip>
          ))}
        </div>
      </div>

      {clusters.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-1.5 lg:ml-1.5 lg:py-0">
          <span aria-hidden="true" className="hidden h-6 w-px shrink-0 bg-line lg:block" />
          <span id={colorLabelId} className="text-13 text-ink-2">
            Color
          </span>
          <div role="group" aria-labelledby={colorLabelId} className="flex items-center gap-1.5 pointer-coarse:gap-4.5">
            {clusters.map((cluster) => (
              <ColorDot
                key={cluster.id}
                name={cluster.name}
                hex={cluster.hex}
                selected={activeColorIds.includes(cluster.id)}
                onClick={(event) => onDot(event, cluster.id)}
              />
            ))}
          </div>
        </div>
      ) : null}

      {projects.length > 1 ? (
        <label className="flex items-center gap-2.5 py-1.5 lg:py-0">
          <span className="text-13 text-ink-2">Project</span>
          <Select
            fill="card"
            value={project}
            onChange={(event) => onProject(event.target.value)}
            className="min-w-0 flex-1 lg:w-[220px] lg:flex-none"
          >
            <option value={ALL_PROJECTS}>All projects</option>
            {projects.map((option) => (
              <option key={option.value ?? NO_PROJECT} value={option.value ?? NO_PROJECT}>
                {option.label} ({option.count})
              </option>
            ))}
          </Select>
        </label>
      ) : null}

      <div className="flex min-h-11 items-center gap-3 lg:ml-auto lg:min-h-0">
        <p className="text-13 text-ink-2">
          {countLabel}
          {colorNames ? `  |  ${colorNames}` : null}
        </p>
        {anyActive ? (
          <button
            type="button"
            onClick={onClear}
            className="touch-target cursor-pointer text-13 text-ink underline decoration-line underline-offset-4 transition-colors hover:decoration-ink"
          >
            Clear
          </button>
        ) : null}
      </div>
      <p className="sr-only" aria-live="polite">
        {shown === 1 ? "1 sample shown" : `${shown} samples shown`}
      </p>
    </div>
  );
}

"use client";

import { useId } from "react";
import { ProjectSwitcher } from "@/components/studio/ProjectSwitcher";
import { Button } from "@/components/ui/Button";
import { Checkbox, Select } from "@/components/ui/Field";
import { cx } from "@/lib/cx";
import type { RepeatSummary } from "@/lib/data/repeat";
import type { ToolProjectOption } from "@/lib/data/toolkit-common";
import type { Hex, PaletteColor } from "@/lib/types";
import { BackgroundSwatches } from "./BackgroundSwatches";
import type { MotifState } from "./useMotif";

// The Repeat Maker's left pane (RepeatMaker.dc.html:37-62): the project and its saved
// repeats, the motif on its background with where it came from and "Replace motif", the
// background swatches (the base cloths, the project's palette, and any color) and "Show
// tile lines".
//
// From xl it is the mockup's 200px column. Below xl it is a block over the preview: the
// motif thumbnail beside its caption and button, then the swatches and the checkbox, in the
// same order, so the focus order is the same at every width. Below lg the swatches and the
// checkbox are in "Edit repeat" with the other settings.

export const REPEAT_MAKER_HREF = "/studio/tools/repeat-maker";

export interface MotifPaneProps {
  project: ToolProjectOption;
  projects: ToolProjectOption[];
  repeats: RepeatSummary[];
  /** The open repeat's id, or null for a new one. */
  repeatId: string | null;
  onOpenRepeat: (id: string | null) => void;
  /** Before another project opens (the switcher's onBeforeOpen): false stays on this one. */
  onBeforeOpenProject?: () => boolean;
  motif: MotifState;
  /** Where the motif came from: its title or caption. */
  motifLabel: string | null;
  onReplace: () => void;
  uploading: boolean;
  backgrounds: PaletteColor[];
  background: Hex;
  onBackground: (hex: Hex) => void;
  showLines: boolean;
  onShowLines: (show: boolean) => void;
  locked?: boolean;
  className?: string;
}

const NEW = "__new__";

/** "Half-drop, 28 x 28 cm, Test checker A": the motif too, so two repeats of one size can be told apart. */
function repeatName(repeat: RepeatSummary): string {
  return `${repeat.label}, ${repeat.motifLabel}`;
}

export function MotifPane({
  project,
  projects,
  repeats,
  repeatId,
  onOpenRepeat,
  onBeforeOpenProject,
  motif,
  motifLabel,
  onReplace,
  uploading,
  backgrounds,
  background,
  onBackground,
  showLines,
  onShowLines,
  locked = false,
  className,
}: MotifPaneProps) {
  const captionId = useId();
  const openRepeat = repeats.find((repeat) => repeat.id === repeatId) ?? null;
  const ready = motif.phase === "ready" ? motif.motif : null;
  const caption =
    motif.phase === "none"
      ? "No motif yet. Choose one of your pictures or upload one."
      : motif.phase === "error"
        ? motif.message
        : uploading
          ? "Uploading the motif to your Swatchbook."
          : ready?.sample
            ? "This picture has no file, so a drawn sample stands in. Upload the motif to repeat your own."
            : (motifLabel ?? "");

  return (
    <aside
      aria-label="Motif"
      className={cx(
        "grid grid-cols-[96px_minmax(0,1fr)] content-start gap-x-4 gap-y-3 border-b border-line px-4 py-4 sm:px-5",
        "relative xl:flex xl:w-[200px] xl:shrink-0 xl:flex-col xl:gap-3 xl:overflow-y-auto xl:[&>*]:shrink-0 xl:border-r xl:border-b-0 xl:p-5",
        className,
      )}
    >
      <div className="col-span-2 flex flex-col gap-2 sm:flex-row xl:flex-col">
        <ProjectSwitcher
          projects={projects}
          value={project}
          basePath={REPEAT_MAKER_HREF}
          onBeforeOpen={onBeforeOpenProject}
          className="sm:max-w-[320px] sm:flex-1 xl:max-w-none"
        />
        {repeats.length > 0 ? (
          <label className="flex min-w-0 flex-col gap-1.5 sm:max-w-[320px] sm:flex-1 xl:max-w-none">
            <span className="sr-only">Repeat</span>
            <Select
              value={repeatId ?? NEW}
              disabled={locked}
              // The closed select shows the start of the name in the narrow column; the full one on hover.
              title={openRepeat ? repeatName(openRepeat) : "New repeat"}
              onChange={(event) => onOpenRepeat(event.target.value === NEW ? null : event.target.value)}
            >
              {repeats.map((repeat) => (
                <option key={repeat.id} value={repeat.id}>
                  {repeatName(repeat)}
                </option>
              ))}
              <option value={NEW}>New repeat</option>
            </Select>
          </label>
        ) : null}
      </div>

      <span className="col-span-2 text-14 font-semibold xl:pt-2">Motif</span>
      <div
        className="relative flex h-24 items-center justify-center overflow-hidden border border-line xl:h-[150px]"
        style={{ backgroundColor: background }}
      >
        {ready ? (
          // The motif as it is, from its stored file, this browser, or the drawn sample.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={ready.previewSrc}
            alt={ready.sample ? "" : (motifLabel ?? "")}
            className="max-h-[80%] max-w-[80%] object-contain"
          />
        ) : (
          <span className="text-12 text-ink-2">{motif.phase === "loading" ? "Opening" : "No motif"}</span>
        )}
      </div>
      <div className="flex min-w-0 flex-col items-start gap-3">
        <p id={captionId} aria-live="polite" className="text-13 leading-[1.45] text-ink-2">
          {caption}
        </p>
        <Button variant="outline" size="sm" disabled={locked || uploading} onClick={onReplace} aria-describedby={captionId}>
          {motif.phase === "none" ? "Choose a motif" : "Replace motif"}
        </Button>
      </div>

      {/* Below lg the background and the tile lines move into "Edit repeat", so the preview
          comes up the page. */}
      <div className="col-span-2 flex flex-col gap-3 max-lg:hidden xl:pt-2.5">
        <BackgroundSwatches backgrounds={backgrounds} value={background} onChange={onBackground} disabled={locked} />
        <Checkbox checked={showLines} onChange={(event) => onShowLines(event.target.checked)}>
          Show tile lines
        </Checkbox>
      </div>
    </aside>
  );
}

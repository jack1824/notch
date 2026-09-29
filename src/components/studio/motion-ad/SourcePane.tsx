"use client";

import { useRouter } from "next/navigation";
import { useRef, type ChangeEvent, type ComponentProps } from "react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { GarmentFlat } from "@/components/ui/GarmentPlaceholder";
import { strokeOn } from "@/lib/color";
import { cx } from "@/lib/cx";
import type { StudioProjectRef, ToolProjectView } from "@/lib/data/studio";

// The motion ad's source (MotionAd.dc.html:33-39): the project, the photo the ad is made
// from and the depth found in it. The depth map is an illustration of what Depth Anything
// returns (lighter is closer); the real one is computed from the photo in M7, and until then
// a chosen photo shows in its tile while the preview keeps the garment flat.
//
// From xl it is the mockup's 240px column. Below xl it is a compact block over the preview:
// the project, then the photo and the depth map as 104 x 96 thumbnails with the sentence beside
// them, and "Choose another photo" under the sentence (under everything on phones). One set
// of elements serves both: a grid places them below xl, a column lists them in the mockup's
// order from xl. Only the select and the button take focus, in the same order in both.

const MOTION_AD_HREF = "/studio/tools/motion-ad";

/** MotionAd.dc.html:37. An illustration of a depth map, so it keeps its gradient. */
const DEPTH_MAP = "radial-gradient(ellipse 38% 46% at 50% 52%, #F2F2F2 0%, #9A9A9A 55%, #2A2A2A 100%)";

/** A photo the student chose: a local object URL, owned (and released) by the tool. */
export interface ChosenPhoto {
  url: string;
  name: string;
}

export interface SourcePaneProps extends ComponentProps<"aside"> {
  project: ToolProjectView;
  /** Every active project, for the project switcher. */
  projects: StudioProjectRef[];
  /** The photo chosen with "Choose another photo", shown in place of the garment tile. */
  photo: ChosenPhoto | null;
  /** Called with the image file the student picked. */
  onChoosePhoto: (file: File) => void;
}

export function SourcePane({ project, projects, photo, onChoosePhoto, className, ...props }: SourcePaneProps) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = Array.from(event.target.files ?? []).find((candidate) => candidate.type.startsWith("image/"));
    if (file) onChoosePhoto(file);
    // Let the same file be chosen again.
    event.target.value = "";
  }

  const figure = "flex min-w-0 flex-col gap-1.5 xl:gap-3.5";
  const caption = "text-14 font-semibold";
  const tile = "h-24 xl:h-[200px]";

  return (
    <aside
      aria-label="Source"
      className={cx(
        "grid grid-cols-[104px_104px_minmax(0,1fr)] gap-x-3 gap-y-3 border-b border-line px-4 py-4",
        "sm:grid-cols-[104px_104px_minmax(0,360px)] sm:gap-x-4 sm:px-5",
        "xl:flex xl:w-[240px] xl:shrink-0 xl:flex-col xl:gap-y-3.5 xl:overflow-y-auto xl:border-r xl:border-b-0 xl:px-5 xl:py-5",
        className,
      )}
      {...props}
    >
      <Select
        size="md"
        fill="paper"
        aria-label="Project"
        defaultValue={project.id}
        onChange={(event) => router.push(`${MOTION_AD_HREF}?project=${encodeURIComponent(event.target.value)}`)}
        className="col-start-1 col-end-4 sm:max-w-[360px] xl:max-w-none"
      >
        {projects.map((option) => (
          <option key={option.id} value={option.id}>
            {option.title}
          </option>
        ))}
      </Select>

      <figure className={cx(figure, "col-start-1 row-start-2 sm:row-end-4")}>
        <figcaption className={caption}>Your photo</figcaption>
        <div
          className={cx(tile, "relative flex items-center justify-center overflow-hidden")}
          style={{ backgroundColor: project.color }}
        >
          {photo ? (
            // A local object URL, which next/image cannot optimize; sized by its tile.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo.url} alt={photo.name} className="absolute inset-0 size-full object-cover" />
          ) : (
            <GarmentFlat
              garment={project.garment}
              tone={strokeOn(project.color)}
              detail={false}
              strokeWidth={1}
              aria-label={project.title}
              // The mockup's 90 x 126 flat at a 1px line; the thumbnail's smaller flat keeps
              // about the same line.
              className="h-[68px] w-[48px] max-xl:[stroke-width:1.8] xl:h-[126px] xl:w-[90px]"
            />
          )}
        </div>
      </figure>

      <Button
        variant="quiet"
        size="sm"
        onClick={() => input.current?.click()}
        className="col-start-1 col-end-4 row-start-3 justify-self-start sm:col-start-3 sm:self-end xl:self-start"
      >
        Choose another photo
      </Button>
      <input ref={input} type="file" accept="image/*" hidden onChange={choose} />

      <figure className={cx(figure, "col-start-2 row-start-2 sm:row-end-4")}>
        <figcaption className={caption}>Depth we found</figcaption>
        <div
          role="img"
          aria-label="Depth map: the garment is lighter, so it sits closer than the wall"
          className={cx(tile, "forced-color-adjust-none")}
          style={{ background: DEPTH_MAP }}
        />
      </figure>

      <p className="col-start-3 row-start-2 self-center text-13 leading-normal text-ink-2 sm:self-start">
        Lighter means closer. The garment is lifted off the background, so the camera can move around it.
      </p>
    </aside>
  );
}

import type { ComponentProps } from "react";
import { Tag } from "@/components/ui/Chip";
import { cx } from "@/lib/cx";
import type { PaletteColor } from "@/lib/types";

/** Where reading a picture's colors has got to (readImage in src/lib/image-prep.ts). */
export type PaletteTagsState =
  /** The picture is being read: a line holds the row's height until the names come. */
  | { status: "reading" }
  /** The named palette, most used first. */
  | { status: "ready"; colors: readonly PaletteColor[] }
  /** No picture, or nothing could be read: the block is left out and the save still works. */
  | { status: "none" };

export interface PaletteTagsProps extends Omit<ComponentProps<"div">, "children"> {
  state: PaletteTagsState;
  /** The label over the tags. */
  label?: string;
}

/** The most names shown: a palette holds five at most. */
const MAX_NAMES = 5;

/**
 * "Tagged for you" (MobileCapture.dc.html:30-38, beside the 96 x 120 picture): the palette's
 * color names as filled tags, the item's first tags once it is saved. While the picture is
 * being read, a plain "Reading the colors" line keeps the row's height (no shimmer); with
 * nothing to show, it renders nothing. Screen readers hear "Reading the colors", then the
 * names, from one polite status line that stays while the block shows. Presentational: the
 * capture sheet and the share page read the picture and pass the state.
 */
export function PaletteTags({ state, label = "Tagged for you", className, ...rest }: PaletteTagsProps) {
  const names =
    state.status === "ready" ? [...new Set(state.colors.map((color) => color.name))].slice(0, MAX_NAMES) : [];
  if (state.status === "none" || (state.status === "ready" && names.length === 0)) return null;

  return (
    <div className={cx("flex min-w-0 flex-col gap-2", className)} {...rest}>
      <span className="text-13 text-ink-2">{label}</span>
      {state.status === "reading" ? (
        <span aria-hidden="true" className="flex min-h-7.5 items-center text-13 text-chalk">
          Reading the colors
        </span>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {names.map((name) => (
            <li key={name}>
              <Tag>{name}</Tag>
            </li>
          ))}
        </ul>
      )}
      <span role="status" className="sr-only">
        {state.status === "reading" ? "Reading the colors" : `Tagged ${names.join(", ")}`}
      </span>
    </div>
  );
}

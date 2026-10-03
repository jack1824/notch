import type { ComponentProps } from "react";

import { cx } from "@/lib/cx";
import { tileNeedsEdge } from "@/lib/pdf/layout";
import type { Hex, PaletteColor } from "@/lib/types";

export interface PaletteListProps extends Omit<ComponentProps<"ul">, "children"> {
  /** The project's named palette, in the student's order. */
  palette: PaletteColor[];
  /** Names the list for screen readers. Default "Palette". */
  label?: string;
  /**
   * The page color behind the chips, on a template's page: a chip that would melt into it
   * (Raw khadi on Craft's cream) gets a hairline in the line color, as the PDF draws it.
   */
  edgeAgainst?: Hex;
}

/**
 * A project's named palette in the mood board chapter (Portfolio.dc.html:65-70): a column of
 * 28px square chips, each with its name in mono 12px beside it (named-palette labels are on
 * the mono allow-list). The chip is the student's color, set inline and kept in forced
 * colors, because the color is the content. The name carries the meaning, so the chip is
 * hidden from screen readers.
 */
export function PaletteList({ palette, label = "Palette", edgeAgainst, className, ...props }: PaletteListProps) {
  return (
    <ul {...props} aria-label={label} className={cx("flex flex-col gap-2", className)}>
      {palette.map((color) => (
        <li key={`${color.hex}-${color.name}`} className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className={cx(
              "size-7 shrink-0 forced-color-adjust-none",
              edgeAgainst && tileNeedsEdge(color.hex, edgeAgainst) && "outline outline-1 -outline-offset-1 outline-line",
            )}
            style={{ backgroundColor: color.hex }}
          />
          <span className="font-mono text-12">{color.name}</span>
        </li>
      ))}
    </ul>
  );
}

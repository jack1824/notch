import type { ComponentProps } from "react";

import { cx } from "@/lib/cx";
import type { TechPackExcerptView } from "@/lib/data/public";

export interface MeasurementTableProps extends Omit<ComponentProps<"div">, "children"> {
  /** Size names for the value columns, in order ("S", "M"). */
  sizes: TechPackExcerptView["sizes"];
  /** One row per point of measure; `values` follow `sizes`, undefined where none was taken. */
  rows: TechPackExcerptView["rows"];
  /** Read by screen readers only, e.g. "Measurements for Look 3, the rain dress, in cm". */
  caption: string;
}

// Portfolio.dc.html:93-106. Cells are padded 10px 8px; the header row is 600 with a 1px ink
// rule under it, the body is mono 13px with line-soft rules between rows. The mockup sets no
// line height, so the table uses the font's own (normal), which gives its 39px rows.
const cell = "px-2 py-2.5";
const valueCell = cx(cell, "text-right tabular-nums");

/** 88, 1.5, 0.5: numbers as the student entered them. A missing value stays blank. */
function format(value: number | undefined): string {
  return value === undefined || Number.isNaN(value) ? "" : String(value);
}

/**
 * The tech pack excerpt on a project page: a real table of points of measure, one column
 * per size and the tolerance, all in centimetres. The first cell of each row is its row
 * header ("A  Bust", the code and name two spaces apart as in the mockup). Values are mono,
 * as measurements are on the mono allow-list; the header row is sans.
 *
 * The wrapper scrolls sideways if a narrow screen cannot fit every size column.
 */
export function MeasurementTable({ sizes, rows, caption, className, ...props }: MeasurementTableProps) {
  return (
    <div {...props} className={cx("overflow-x-auto", className)}>
      <table className="w-full border-collapse text-14 leading-[normal]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-ink">
            <th scope="col" className={cx(cell, "text-left font-semibold")}>
              Point of measure
            </th>
            {sizes.map((size) => (
              <th key={size} scope="col" className={cx(cell, "text-right font-semibold")}>
                {size}
              </th>
            ))}
            <th scope="col" className={cx(cell, "text-right font-semibold")}>
              <abbr title="Tolerance" className="no-underline">
                Tol.
              </abbr>
            </th>
          </tr>
        </thead>
        <tbody className="font-mono text-13 leading-[normal]">
          {rows.map((row) => (
            <tr key={row.code} className="border-b border-line-soft last:border-b-0">
              <th scope="row" className={cx(cell, "text-left font-normal whitespace-pre")}>
                {`${row.code}  ${row.name}`}
              </th>
              {sizes.map((size, index) => (
                <td key={size} className={valueCell}>
                  {format(row.values[index])}
                </td>
              ))}
              <td className={valueCell}>{format(row.tolerance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

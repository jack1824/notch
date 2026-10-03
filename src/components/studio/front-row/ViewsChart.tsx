import type { FrontRowView } from "@/lib/data/front-row";
import { cx } from "@/lib/cx";

// The Portfolio views line chart (FrontRow.dc.html:55-60), plain SVG. All views in indigo,
// recruiter and brand views in tape (drawn only once there are any: brand accounts come
// later), the student's latest calendar date in the period as a dashed marker. The viewBox is the
// mockup's 700 x 200 stretched to the panel (preserveAspectRatio none); strokes do not
// scale, so lines stay 2.5px at any width. The marker label is HTML over the chart, since
// SVG text would stretch with the drawing.
//
// Tape yellow is 1.8:1 on the card, under the 3:1 a line needs to be seen (WCAG 1.4.11),
// so the brand line runs over a slightly wider ink casing: a 1px edge each side that
// holds 3.9:1 on the card, while the line itself stays tape as drawn. The legend swatch
// (PortfolioViews) carries the same edge.

export type ViewSeries = FrontRowView["series"];

export interface ViewsChartProps {
  series: ViewSeries;
  className?: string;
}

const WIDTH = 700;
/** y of a zero value, and the height a value can rise over it (FrontRow.dc.html:57-58). */
const BASELINE = 190;
const PLOT_HEIGHT = 170;
/**
 * The highest value reaches three quarters of the plot, so the top stays clear for the
 * marker label (the mockup's line also peaks well under it, at y 58). One scale for both
 * lines, so the brand line is as small as it really is.
 */
const HEADROOM = 0.75;
const GRIDLINES = "M0 50 H700 M0 100 H700 M0 150 H700";
const MARKER_TOP = 20;
const MARKER_BOTTOM = 196;
/** Past this share of the width the marker label sits left of its line, so it never runs off the chart. */
const LABEL_FLIP = 0.6;

const round = (value: number) => Math.round(value * 10) / 10;

/** Points spread evenly across the width; a single point sits in the middle. */
function xAt(index: number, count: number): number {
  return count > 1 ? (index / (count - 1)) * WIDTH : WIDTH / 2;
}

function linePath(values: number[], top: number): string {
  return values
    .map((value, index) => {
      const x = round(xAt(index, values.length));
      const y = round(BASELINE - (value / top) * PLOT_HEIGHT);
      return `${index === 0 ? "M" : "L"}${x} ${y}`;
    })
    .join(" ");
}

/** The casing: 1px of ink at this opacity each side of the 2.5px line, #7c7c7f on the card. */
const CASING_WIDTH = 4.5;
const CASING_OPACITY = 0.55;

const lineProps = {
  fill: "none",
  strokeWidth: 2.5,
  strokeLinejoin: "round",
  strokeLinecap: "round",
  vectorEffect: "non-scaling-stroke",
} as const;

export function ViewsChart({ series, className }: ViewsChartProps) {
  const { all, brand, labels, marker, summary } = series;
  const hasBrand = brand.some((value) => value > 0);
  const top = Math.max(1, ...all, ...brand) / HEADROOM;
  const count = all.length;
  const markerX = marker && count > 0 ? xAt(Math.min(marker.index, count - 1), count) : null;
  const markerShare = markerX === null ? 0 : markerX / WIDTH;
  const brandPath = hasBrand ? linePath(brand, top) : null;

  return (
    <div className={cx("relative h-40 sm:h-50", className)}>
      {/* forced-color-adjust keeps the two series colors apart in Windows high contrast. */}
      <svg
        viewBox={`0 0 ${WIDTH} 200`}
        preserveAspectRatio="none"
        role="img"
        aria-label={summary}
        className="block size-full overflow-visible forced-color-adjust-none"
      >
        <path d={GRIDLINES} fill="none" strokeWidth={1} vectorEffect="non-scaling-stroke" className="stroke-line-soft" />
        <path d={linePath(all, top)} {...lineProps} className="stroke-indigo" />
        {brandPath ? (
          <>
            <path d={brandPath} {...lineProps} strokeWidth={CASING_WIDTH} strokeOpacity={CASING_OPACITY} className="stroke-ink" />
            <path d={brandPath} {...lineProps} className="stroke-tape" />
          </>
        ) : null}
        {markerX !== null ? (
          <path
            d={`M${round(markerX)} ${MARKER_TOP} L${round(markerX)} ${MARKER_BOTTOM}`}
            fill="none"
            strokeWidth={1}
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
            className="stroke-ink"
          />
        ) : null}
      </svg>

      {/* The label's baseline sits at y 30 of 200, 8px from the line (FrontRow.dc.html:59).
          10.5px is the distance from the top of a 12px line box to its baseline. */}
      {marker && markerX !== null ? (
        <span
          aria-hidden="true"
          className="absolute top-[calc(15%-10.5px)] font-mono text-12 leading-none whitespace-nowrap text-ink"
          style={
            markerShare > LABEL_FLIP
              ? { right: `calc(${round((1 - markerShare) * 100)}% + 8px)` }
              : { left: `calc(${round(markerShare * 100)}% + 8px)` }
          }
        >
          {marker.label}
        </span>
      ) : null}

      {/* The numbers for screen readers. sr-only goes on a wrapper, and the table is fixed at
          1px: a table otherwise keeps its content width whatever its width says, and would
          widen the page on phones. */}
      <div className="sr-only">
        <table className="w-px table-fixed">
          <caption>Portfolio views per point on the chart, oldest first</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">All views</th>
              {hasBrand ? <th scope="col">Recruiters and brands</th> : null}
            </tr>
          </thead>
          <tbody>
            {all.map((value, index) => (
              <tr key={index}>
                <th scope="row">
                  {labels[index] ?? index + 1}
                  {marker?.index === index ? `, ${marker.label}` : null}
                </th>
                <td>{value}</td>
                {hasBrand ? <td>{brand[index] ?? 0}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

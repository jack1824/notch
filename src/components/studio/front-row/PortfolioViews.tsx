import { Panel } from "@/components/ui/Panel";
import { cx } from "@/lib/cx";
import type { FrontRowView } from "@/lib/data/front-row";
import { ViewsChart } from "./ViewsChart";

// "Portfolio views" (FrontRow.dc.html:50-65): the totals on the title's baseline, the line
// chart and its legend. Views and visits (landings) always; views by recruiters and brands,
// and their line in the legend, only once there are any (brand accounts come later).

export interface PortfolioViewsProps {
  totals: FrontRowView["totals"];
  series: FrontRowView["series"];
  className?: string;
}

// The tape swatch has the chart line's 1px ink edge (ViewsChart), so it reads on the card.
const LEGEND = [
  { label: "All views", swatch: "bg-indigo" },
  { label: "Recruiters and brands", swatch: "bg-tape outline outline-ink/55" },
] as const;

export function PortfolioViews({ totals, series, className }: PortfolioViewsProps) {
  const views = `${totals.views.toLocaleString("en-IN")} ${totals.views === 1 ? "view" : "views"}`;
  const visits = `${totals.visits.toLocaleString("en-IN")} ${totals.visits === 1 ? "visit" : "visits"}`;
  const brand = totals.brandViews > 0 ? totals.brandViews.toLocaleString("en-IN") : null;
  const hasBrandLine = series.brand.some((value) => value > 0);
  const legend = hasBrandLine ? LEGEND : LEGEND.slice(0, 1);

  return (
    <Panel
      title="Portfolio views"
      titleSize={17}
      padding={20}
      gap={10}
      // In a narrow panel (phones) the totals drop under the title instead of squeezing it.
      headerClassName="flex-wrap gap-y-1"
      action={
        <span className="font-mono text-12 whitespace-nowrap text-ink-2">
          <span aria-hidden="true">{`${views} | ${visits}${brand ? ` | ${brand} by recruiters` : ""}`}</span>
          <span className="sr-only">{`${views}, ${visits}${brand ? `, ${brand} by recruiters and brands` : ""}`}</span>
        </span>
      }
      className={className}
    >
      <ViewsChart series={series} />
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-13 text-ink-2">
        {legend.map(({ label, swatch }) => (
          <span key={label} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cx("h-[3px] w-4 shrink-0 forced-color-adjust-none", swatch)} />
            {label}
          </span>
        ))}
      </div>
    </Panel>
  );
}

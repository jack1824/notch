import type { ReactNode } from "react";
import { Panel } from "@/components/ui/Panel";
import { cx } from "@/lib/cx";
import type { FrontRowView } from "@/lib/data/front-row";

// "Where visitors came from" (FrontRow.dc.html:81-90): one stacked bar of the sources and a
// legend that also prints each share, so the colors never carry the numbers alone. Under them,
// the links to share (`footer`): the tagged ?ref= links are what fill this panel.

export interface VisitorSourcesProps {
  sources: FrontRowView["sources"];
  /** The share links (ShareLinks), under the sources. */
  footer?: ReactNode;
  className?: string;
}

type Source = FrontRowView["sources"][number]["source"];

/**
 * Each source's fill, in the mockup's order. The order stays fixed for every period, so a
 * source keeps its place in the bar when the period changes. LinkedIn's slate blue has no
 * token (FrontRow.dc.html:86), so it is inline.
 */
const SWATCH: Record<Source, { className?: string; color?: string }> = {
  instagram: { className: "bg-indigo" },
  qr: { className: "bg-tape" },
  linkedin: { color: "#6C7FA8" },
  search: { className: "bg-line" },
  other: { className: "bg-ink-2" },
  direct: { className: "bg-chalk" },
};

const ORDER = Object.keys(SWATCH) as Source[];

function Swatch({ source, className, style }: { source: Source; className?: string; style?: { width: string } }) {
  const swatch = SWATCH[source];
  return (
    <span
      aria-hidden="true"
      className={cx("forced-color-adjust-none", swatch.className, className)}
      style={swatch.color ? { ...style, backgroundColor: swatch.color } : style}
    />
  );
}

export function VisitorSources({ sources, footer, className }: VisitorSourcesProps) {
  const ordered = [...sources].sort((a, b) => ORDER.indexOf(a.source) - ORDER.indexOf(b.source));
  const total = ordered.reduce((sum, source) => sum + source.share, 0);

  return (
    // A container, so the legend drops to one column when the panel is narrow (three panels
    // beside the sidebar at 1024px) and keeps the mockup's two columns otherwise.
    <Panel
      title="Where visitors came from"
      titleSize={17}
      padding={20}
      gap={10}
      footer={footer}
      className={cx("@container", className)}
    >
      {total > 0 ? (
        <>
          <div aria-hidden="true" className="flex h-5.5">
            {ordered.map((source) => (
              <Swatch key={source.source} source={source.source} style={{ width: `${(source.share / total) * 100}%` }} />
            ))}
          </div>
          <ul className="grid gap-2 text-14 @min-[300px]:grid-cols-2">
            {ordered.map((source) => (
              <li key={source.source} className="flex items-start gap-2">
                <Swatch source={source.source} className="mt-1.5 size-2.5 shrink-0" />
                {/* The share sits under its label: at the panel's width a label and its
                    share do not fit on one line in every cell, and a mix looks accidental. */}
                <span className="flex min-w-0 flex-col">
                  <span>{source.label}</span>
                  <span className="font-mono text-12 text-chalk">
                    {source.share}%<span className="sr-only">{`, ${source.count} ${source.count === 1 ? "visit" : "visits"}`}</span>
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-14 text-ink-2">Where your visitors come from shows up after the first visits.</p>
      )}
    </Panel>
  );
}

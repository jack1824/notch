import { Badge } from "@/components/ui/Badge";
import { Panel } from "@/components/ui/Panel";
import type { FrontRowView } from "@/lib/data/front-row";

// "Who looked" (FrontRow.dc.html:66-71): one row per kind of viewer, what they did in the
// period. Recruiters and brands cannot sign in yet, so every visitor is counted without a
// name; brand rows (a role, a badge) arrive with brand accounts.

export interface WhoLookedProps {
  audience: FrontRowView["audience"];
  className?: string;
}

export function WhoLooked({ audience, className }: WhoLookedProps) {
  return (
    <Panel
      title="Who looked"
      titleSize={17}
      padding={20}
      gap={4}
      // 8px under the title, then the 4px gap (FrontRow.dc.html:68).
      headerClassName="pb-2"
      className={className}
    >
      <p className="border-t border-line pt-2.5 pb-1 text-14 text-ink-2">
        Recruiters and brands can&apos;t sign in to Notch yet, so every visitor is counted without a name. When they can,
        you&apos;ll see who looked here.
      </p>
      {audience.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {audience.map((row) => (
            <li key={`${row.key}-${row.label}-${row.detail}`} className="flex flex-col gap-1 border-t border-line py-2.5">
              <span className="flex items-center justify-between gap-3">
                <span className="text-15 font-semibold">{row.label}</span>
                {row.badge ? <Badge>{row.badge}</Badge> : null}
              </span>
              <span className="text-13 text-ink-2">{row.detail}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t border-line pt-2.5 text-14 text-ink-2">No visits in this period.</p>
      )}
    </Panel>
  );
}

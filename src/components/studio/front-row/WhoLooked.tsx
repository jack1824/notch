import { Badge } from "@/components/ui/Badge";
import { Panel } from "@/components/ui/Panel";
import type { FrontRowView } from "@/lib/data/studio";

// "Who looked" (FrontRow.dc.html:67-71): signed-in recruiters and brands, each a role, a
// badge and what they did. Everyone else is counted anonymously in the chart.

export interface WhoLookedProps {
  viewers: FrontRowView["whoLooked"];
  className?: string;
}

export function WhoLooked({ viewers, className }: WhoLookedProps) {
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
      {viewers.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {viewers.map((viewer) => (
            <li key={`${viewer.role}-${viewer.detail}`} className="flex flex-col gap-1 border-t border-line py-2.5">
              <span className="flex items-center justify-between gap-3">
                <span className="text-15 font-semibold">{viewer.role}</span>
                <Badge>{viewer.kind}</Badge>
              </span>
              <span className="text-13 text-ink-2">{viewer.detail}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t border-line pt-2.5 text-14 text-ink-2">
          Recruiters and brands who sign in to look at your work show up here.
        </p>
      )}
    </Panel>
  );
}

import { Panel } from "@/components/ui/Panel";
import type { FrontRowView } from "@/lib/data/studio";

// "Reels and 3D ads" (FrontRow.dc.html:91-95): what the student made with the tools, with
// saves and shares. A tile in the asset's color stands in for its first frame.

export interface ReelsAndAdsProps {
  assets: FrontRowView["assets"];
  className?: string;
}

export function ReelsAndAds({ assets, className }: ReelsAndAdsProps) {
  return (
    <Panel
      title="Reels and 3D ads"
      titleSize={17}
      padding={20}
      gap={8}
      // 4px under the title, then the 8px gap (FrontRow.dc.html:92).
      headerClassName="pb-1"
      className={className}
    >
      {assets.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {assets.map((asset) => (
            <li key={asset.id} className="flex items-center gap-3 border-t border-line py-2">
              <span
                aria-hidden="true"
                className="h-14 w-9 shrink-0 forced-color-adjust-none"
                style={{ backgroundColor: asset.color }}
              />
              <span className="min-w-0 flex-1 text-14">{asset.title}</span>
              <span className="shrink-0 font-mono text-12">{asset.stat}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t border-line pt-2 text-14 text-ink-2">
          Reels and 3D ads you make show their saves and shares here.
        </p>
      )}
    </Panel>
  );
}

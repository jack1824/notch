import Link from "next/link";
import { Panel } from "@/components/ui/Panel";
import type { FrontRowView } from "@/lib/data/front-row";

// "Reels and 3D ads" (FrontRow.dc.html:91-95): what the student made with the tools, newest
// first, each opening its project. A tile in the project's color stands in for the first
// frame. Saves and plays are not counted: Instagram does not share them with other apps.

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
        <>
          <ul className="flex flex-col gap-2">
            {assets.map((asset) => (
              <li key={asset.id} className="border-t border-line">
                <Link href={asset.href} className="flex items-center gap-3 py-2 transition-colors hover:text-accent">
                  <span
                    aria-hidden="true"
                    className="h-14 w-9 shrink-0 forced-color-adjust-none"
                    style={{ backgroundColor: asset.color }}
                  />
                  <span className="min-w-0 flex-1 text-14">{asset.title}</span>
                  <span className="shrink-0 font-mono text-12">{asset.made}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="text-13 text-ink-2">Instagram doesn&apos;t share saves or plays with other apps, so Notch can&apos;t count them here.</p>
        </>
      ) : (
        <p className="border-t border-line pt-2 text-14 text-ink-2">
          Reels and 3D ads you make show here.{" "}
          <Link
            href="/studio/tools/motion-ad"
            className="touch-target font-semibold whitespace-nowrap text-accent hover:text-accent-hover"
          >
            Make a 3D motion ad
          </Link>
        </p>
      )}
    </Panel>
  );
}

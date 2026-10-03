"use client";

import Link from "next/link";
import { useId, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import type { ShareLinkView } from "@/lib/data/front-row";
import { ShareLinks } from "./ShareLinks";
import { useCopyLink } from "./useCopyLink";

// Front Row before anyone has looked (docs/SCREENS.md §7): what will show up here, the
// portfolio address with a button that copies it, and the tagged links. With nothing
// published yet the link opens an empty page, so publishing comes first.

export interface FrontRowEmptyProps {
  /** The public portfolio path, "/aditirao". */
  portfolioHref: string;
  shareLinks: readonly ShareLinkView[];
  hasPublished: boolean;
}

// The origin never changes while the page is open, so there is nothing to subscribe to.
const subscribe = () => () => {};
const clientOrigin = () => window.location.origin;
// On the server and during hydration the address is the path alone; the full address
// follows right after, so the server and the first client render match.
const serverOrigin = () => "";

export function FrontRowEmpty({ portfolioHref, shareLinks, hasPublished }: FrontRowEmptyProps) {
  const copyLink = useCopyLink();
  const headingId = useId();
  const origin = useSyncExternalStore(subscribe, clientOrigin, serverOrigin);
  const [plain, ...tagged] = shareLinks;

  return (
    <Panel aria-labelledby={headingId} padding={22} gap={16}>
      <h2 id={headingId} className="max-w-[640px] font-serif text-30">
        Your first views will show up here after you publish and share your link
      </h2>
      {hasPublished ? null : (
        <div className="flex flex-col items-start gap-3">
          <p className="text-15">Publish a project from your Workbench first.</p>
          <Button asChild variant="primary" size="md">
            <Link href="/studio/workbench">Open Workbench</Link>
          </Button>
        </div>
      )}
      {/* One click selects the whole address, for when copying is blocked. */}
      <p className="font-mono text-13 break-all text-ink-2 select-all">{`${origin}${portfolioHref}`}</p>
      <Button
        variant={hasPublished ? "primary" : "outline"}
        size="md"
        className="self-start"
        onClick={() => copyLink(plain?.path ?? portfolioHref, "Link copied", portfolioHref)}
      >
        Copy link
      </Button>
      {/* The publish line is already above. */}
      <ShareLinks links={tagged} portfolioHref={portfolioHref} hasPublished className="border-t border-line pt-4" />
    </Panel>
  );
}

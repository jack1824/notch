"use client";

import { useId, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { useToast } from "@/components/ui/Toast";

// Front Row before anyone has looked (docs/SCREENS.md §7): what will show up here, the
// portfolio address and a button that copies it.

export interface FrontRowEmptyProps {
  /** The public portfolio path, "/aditirao". */
  portfolioHref: string;
}

// The origin never changes while the page is open, so there is nothing to subscribe to.
const subscribe = () => () => {};
const clientOrigin = () => window.location.origin;
// On the server and during hydration the address is the path alone; the full address
// follows right after, so the server and the first client render match.
const serverOrigin = () => "";

export function FrontRowEmpty({ portfolioHref }: FrontRowEmptyProps) {
  const { toast } = useToast();
  const headingId = useId();
  const origin = useSyncExternalStore(subscribe, clientOrigin, serverOrigin);
  const address = `${origin}${portfolioHref}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      toast({ title: "Link copied" });
    } catch {
      toast({ title: "Could not copy. Select the address and copy it." });
    }
  }

  return (
    <Panel aria-labelledby={headingId} padding={22} gap={16}>
      <h2 id={headingId} className="max-w-[640px] font-serif text-30">
        Your first views will show up here after you publish and share your link
      </h2>
      {/* One click selects the whole address, for when copying is blocked. */}
      <p className="font-mono text-13 break-all text-ink-2 select-all">{address}</p>
      <Button variant="primary" size="md" className="self-start" onClick={copy}>
        Copy link
      </Button>
    </Panel>
  );
}

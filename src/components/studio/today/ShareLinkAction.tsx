"use client";

import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";

// The action under the Front Row card's "nothing yet" line on Today (docs/DATA_MODEL.md,
// insight rule 4, "Share your portfolio link to start seeing who looks"): the same light pill
// as an insight's action (Studio.dc.html:66), copying the portfolio address the way the Front
// Row empty state does.

export interface ShareLinkActionProps {
  /** The public portfolio path, "/kabirmenon". */
  portfolioHref: string;
}

export function ShareLinkAction({ portfolioHref }: ShareLinkActionProps) {
  const { toast } = useToast();

  async function copy() {
    const address = `${window.location.origin}${portfolioHref}`;
    try {
      await navigator.clipboard.writeText(address);
      toast({ title: "Link copied", action: { label: "View portfolio", href: portfolioHref } });
    } catch {
      // Copying can be blocked (permissions, an insecure page): give the address to copy by hand.
      toast({ title: "Could not copy the link", description: address });
    }
  }

  return (
    <Button variant="onDark" size="md" className="self-start" onClick={copy}>
      Copy portfolio link
    </Button>
  );
}

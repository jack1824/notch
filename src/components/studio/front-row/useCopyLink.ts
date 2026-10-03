"use client";

import { useCallback } from "react";
import { useToast } from "@/components/ui/Toast";

// Copies a link to the student's portfolio (a path such as "/aditirao?ref=qr", put after the
// site's own address), for Front Row's share panel, its insights and Today's card. Copying can
// be blocked (permissions, an insecure page): the toast then gives the address to copy by hand.

export function useCopyLink(): (path: string, copiedTitle: string, viewHref?: string) => Promise<void> {
  const { toast } = useToast();
  return useCallback(
    async (path, copiedTitle, viewHref) => {
      const address = `${window.location.origin}${path}`;
      try {
        await navigator.clipboard.writeText(address);
        toast({ title: copiedTitle, action: viewHref ? { label: "View portfolio", href: viewHref } : undefined });
      } catch {
        toast({ title: "Could not copy the link", description: address });
      }
    },
    [toast],
  );
}

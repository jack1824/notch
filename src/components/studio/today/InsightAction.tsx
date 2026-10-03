"use client";

import Link from "next/link";
import { useState } from "react";
import { moveProjectToFront } from "@/app/studio/actions";
import { useCopyLink } from "@/components/studio/front-row/useCopyLink";
import { Button, type ButtonSize } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { InsightActionView, ShareLinkView } from "@/lib/data/front-row";
import { settle } from "@/lib/saving";

// The action under a Front Row insight (docs/plans/round3/m8.md §4.3), on Today's card
// (Studio.dc.html:66) and on Front Row (FrontRow.dc.html:36). Three kinds:
// - move_to_front puts the project first on the portfolio (moveProjectToFront in
//   src/app/studio/actions.ts), then says so with a link to the portfolio; it is off while the
//   change saves, and a failure says what went wrong in a toast. Plain state, not a
//   transition: an action awaited in a transition would hold back the Studio's links.
// - link opens a Studio page (the tech pack builder).
// - copy_link copies the portfolio link, tagged ?ref= when the insight is about a source.
// `tone` is the light pill on night (the lead insight) or a text control (the others).

export interface InsightActionProps {
  action: InsightActionView;
  /** The student's portfolio, "/aditirao", for the toasts' "View portfolio" link. */
  portfolioHref: string;
  /** The student's share links, for the copy_link kind's address and toast. */
  shareLinks: readonly ShareLinkView[];
  tone?: "onDark" | "text";
  size?: Extract<ButtonSize, "sm" | "md">;
}

const textControl =
  "touch-target inline-flex h-9 cursor-pointer items-center self-start text-14 font-semibold text-indigo transition-colors hover:text-indigo-hover";

export function InsightAction({ action, portfolioHref, shareLinks, tone = "onDark", size = "md" }: InsightActionProps) {
  const { toast } = useToast();
  const copyLink = useCopyLink();
  const [pending, setPending] = useState(false);

  if (action.kind === "link") {
    return tone === "onDark" ? (
      <Button asChild variant="onDark" size={size} className="self-start">
        <Link href={action.href}>{action.label}</Link>
      </Button>
    ) : (
      <Link href={action.href} className={textControl}>
        {action.label}
      </Link>
    );
  }

  async function act() {
    if (action.kind === "copy_link") {
      const link = shareLinks.find((candidate) => candidate.ref === action.ref) ?? shareLinks[0];
      await copyLink(link?.path ?? portfolioHref, link?.copiedTitle ?? "Link copied", portfolioHref);
      return;
    }
    if (action.kind !== "move_to_front" || pending) return;
    setPending(true);
    const result = await settle(moveProjectToFront(action.projectId));
    setPending(false);
    if (result.ok) toast({ title: action.doneTitle, action: { label: "View portfolio", href: portfolioHref } });
    else toast({ title: result.error });
  }

  return tone === "onDark" ? (
    <Button variant="onDark" size={size} className="self-start" aria-disabled={pending || undefined} onClick={act}>
      {action.label}
    </Button>
  ) : (
    <button type="button" className={cx(textControl, pending && "cursor-wait")} aria-disabled={pending || undefined} onClick={act}>
      {action.label}
    </button>
  );
}

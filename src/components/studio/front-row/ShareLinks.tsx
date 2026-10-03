"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import type { ShareLinkView } from "@/lib/data/front-row";
import { QrCard } from "./QrCard";
import { useCopyLink } from "./useCopyLink";

// Front Row's share panel (docs/plans/round3/DECISIONS.md, "Front Row the same for both
// branches"): a copy button for each link to the portfolio, the plain one and the ones tagged
// ?ref= for an Instagram bio, LinkedIn and QR cards, so Front Row can tell which brings
// visitors. For every student, with or without visits. Before anything is published the link
// opens an empty page, so the panel leads with publishing first. Under the buttons, the QR
// card link as a code to print and save.

export interface ShareLinksProps {
  links: readonly ShareLinkView[];
  portfolioHref: string;
  hasPublished: boolean;
  className?: string;
}

export function ShareLinks({ links, portfolioHref, hasPublished, className }: ShareLinksProps) {
  const copyLink = useCopyLink();
  const qr = links.find((link) => link.ref === "qr");
  return (
    <div className={cx("flex flex-col gap-2.5", className)}>
      {hasPublished ? null : (
        <p className="text-14 text-ink-2">
          Publish a project from your Workbench first.{" "}
          <Link href="/studio/workbench" className="font-semibold text-accent hover:text-accent-hover">
            Open Workbench
          </Link>
        </p>
      )}
      <p className="text-13 text-ink-2">Add ?ref= links to your bio and cards to see which brings visitors.</p>
      <div className="flex flex-wrap gap-2">
        {links.map((link) => (
          <Button key={link.path} variant="outline" size="sm" onClick={() => copyLink(link.path, link.copiedTitle, portfolioHref)}>
            {link.label}
          </Button>
        ))}
      </div>
      {qr ? <QrCard path={qr.path} className="pt-1.5" /> : null}
    </div>
  );
}

"use client";

import { useToast } from "@/components/ui/Toast";
import { Button } from "@/components/ui/Button";

export interface InsightActionProps {
  /** The insight's action, e.g. "Move it to the top". */
  label: string;
  /** What the toast says once it is done, e.g. "Monsoon is first on your portfolio". */
  doneTitle: string;
  /** The student's portfolio, for the toast's "View portfolio" link. */
  portfolioHref: string;
}

/** The light pill under the Front Row insight on Today (Studio.dc.html:66). */
export function InsightAction({ label, doneTitle, portfolioHref }: InsightActionProps) {
  const { toast } = useToast();

  return (
    <Button
      variant="onDark"
      size="md"
      className="self-start"
      onClick={() =>
        toast({ title: doneTitle, action: { label: "View portfolio", href: portfolioHref } })
      }
    >
      {label}
    </Button>
  );
}

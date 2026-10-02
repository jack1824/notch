"use client";

import { useState } from "react";
import { moveProjectToFront } from "@/app/studio/actions";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { settle } from "@/lib/saving";
import type { UUID } from "@/lib/types";

// The light pill under the Front Row insight on Today (Studio.dc.html:66). It puts the
// project the insight is about first on the student's portfolio (moveProjectToFront in
// src/app/studio/actions.ts), then says so with a link to the portfolio. It is off while the
// change saves; a failure says what went wrong in a toast. Plain state, not a transition: an
// action awaited in a transition would hold back the Studio's links until it ended.

export interface InsightActionProps {
  /** The project the insight is about, which the action moves to the front. */
  projectId: UUID;
  /** The insight's action, e.g. "Move it to the top". */
  label: string;
  /** What the toast says once it is done, e.g. "Monsoon is first on your portfolio". */
  doneTitle: string;
  /** The student's portfolio, for the toast's "View portfolio" link. */
  portfolioHref: string;
}

export function InsightAction({ projectId, label, doneTitle, portfolioHref }: InsightActionProps) {
  const { toast } = useToast();
  const [pending, setPending] = useState(false);

  async function act() {
    if (pending) return;
    setPending(true);
    const result = await settle(moveProjectToFront(projectId));
    setPending(false);
    if (result.ok) toast({ title: doneTitle, action: { label: "View portfolio", href: portfolioHref } });
    else toast({ title: result.error });
  }

  return (
    <Button variant="onDark" size="md" className="self-start" aria-disabled={pending || undefined} onClick={act}>
      {label}
    </Button>
  );
}

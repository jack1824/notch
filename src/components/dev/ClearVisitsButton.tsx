"use client";

import { useRouter } from "next/navigation";
import { clearVisits } from "@/app/dev/actions";
import { settle } from "@/lib/saving";
import { ConfirmButton } from "./ConfirmButton";

// "Clear recorded visits" on /dev (round 3, M8 §2.5): every visit recorded on this machine is
// a test visit until M4 deploys. Empties the events table, so Front Row starts empty again for
// every student; asks once first.

export function ClearVisitsButton() {
  const router = useRouter();
  return (
    <ConfirmButton
      label="Clear recorded visits"
      question="Every recorded visit goes, for every student, and Front Row starts empty. Clear them?"
      confirmLabel="Clear visits"
      pendingLabel="Clearing"
      cancelLabel="Keep the visits"
      run={async () => {
        const result = await settle(clearVisits());
        if (!result.ok) return result.error;
        router.refresh();
        const { cleared } = result.value;
        return cleared === 1 ? "1 visit cleared." : `${cleared} visits cleared.`;
      }}
    />
  );
}

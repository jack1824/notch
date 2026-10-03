"use client";

import { resetData } from "@/app/dev/actions";
import { ConfirmButton } from "./ConfirmButton";

// "Reset data" on /dev: starts the local store again from the seed. It throws away every
// change made in the Studio, by every student, so it asks once, with "Keep my changes" as the
// safe first stop.

export function ResetDataButton() {
  return (
    <ConfirmButton
      label="Reset data"
      question="Every change made in the Studio is thrown away, for every student. Reset the data?"
      confirmLabel="Reset to the seed"
      pendingLabel="Resetting"
      cancelLabel="Keep my changes"
      run={async () => {
        try {
          await resetData();
          return "The data is back to the seed.";
        } catch {
          return "The data could not be reset. Try again.";
        }
      }}
    />
  );
}

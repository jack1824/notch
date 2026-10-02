"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { resetData } from "@/app/dev/actions";
import { Button } from "@/components/ui/Button";

// "Reset data" on /dev: starts the local store again from the seed. It throws away every
// change made in the Studio, so it asks once before doing it, with "Keep my changes" as the
// safe first stop. Afterwards focus goes back to "Reset data", and the status line (always in
// the page, so screen readers announce it when it changes) says what happened.

export function ResetDataButton() {
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState("");
  const [pending, startTransition] = useTransition();
  const resetRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  useEffect(() => {
    if (!confirming && returnFocus.current) {
      returnFocus.current = false;
      resetRef.current?.focus();
    }
  }, [confirming]);

  function close(message: string) {
    returnFocus.current = true;
    setConfirming(false);
    setStatus(message);
  }

  function reset() {
    startTransition(async () => {
      try {
        await resetData();
        close("The data is back to the seed.");
      } catch {
        close("The data could not be reset. Try again.");
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-3">
      {confirming ? (
        <div role="group" aria-label="Reset data" className="flex flex-col items-start gap-3">
          <p className="text-15 text-ink">Every change made in the Studio is thrown away. Reset the data?</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="md" disabled={pending} onClick={reset}>
              {pending ? "Resetting" : "Reset to the seed"}
            </Button>
            <Button variant="quiet" size="md" disabled={pending} autoFocus onClick={() => close("")}>
              Keep my changes
            </Button>
          </div>
        </div>
      ) : (
        <Button
          ref={resetRef}
          variant="outline"
          size="md"
          onClick={() => {
            setStatus("");
            setConfirming(true);
          }}
        >
          Reset data
        </Button>
      )}
      <p role="status" className="text-14 text-ink-2">
        {status}
      </p>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";

// A /dev action that throws something away ("Reset data", "Clear recorded visits"): it asks
// once before doing it, with the safe choice as the first stop. Afterwards focus goes back to
// the button, and the status line (always in the page, so screen readers announce it when it
// changes) says what happened. The action runs outside any transition: plain state while it
// is on its way.

export interface ConfirmButtonProps {
  /** The button, and the name of the question's group: "Reset data". */
  label: string;
  /** The question: "Every change made in the Studio is thrown away. Reset the data?" */
  question: string;
  /** The button that does it: "Reset to the seed". */
  confirmLabel: string;
  /** While it runs: "Resetting". */
  pendingLabel: string;
  /** The safe way back: "Keep my changes". */
  cancelLabel: string;
  /** Does it; answers the sentence for the status line. */
  run: () => Promise<string>;
}

export function ConfirmButton({ label, question, confirmLabel, pendingLabel, cancelLabel, run }: ConfirmButtonProps) {
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  useEffect(() => {
    if (!confirming && returnFocus.current) {
      returnFocus.current = false;
      buttonRef.current?.focus();
    }
  }, [confirming]);

  function close(message: string) {
    returnFocus.current = true;
    setConfirming(false);
    setStatus(message);
  }

  async function confirm() {
    if (pending) return;
    setPending(true);
    const message = await run();
    setPending(false);
    close(message);
  }

  return (
    <div className="flex flex-col items-start gap-3">
      {confirming ? (
        <div role="group" aria-label={label} className="flex flex-col items-start gap-3">
          <p className="text-15 text-ink">{question}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="md" aria-disabled={pending || undefined} onClick={confirm}>
              {pending ? pendingLabel : confirmLabel}
            </Button>
            <Button variant="quiet" size="md" disabled={pending} autoFocus onClick={() => close("")}>
              {cancelLabel}
            </Button>
          </div>
        </div>
      ) : (
        <Button
          ref={buttonRef}
          variant="outline"
          size="md"
          onClick={() => {
            setStatus("");
            setConfirming(true);
          }}
        >
          {label}
        </Button>
      )}
      <p role="status" className="text-14 text-ink-2">
        {status}
      </p>
    </div>
  );
}

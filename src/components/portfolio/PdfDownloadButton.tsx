"use client";

import { useState, type ReactNode } from "react";

import { downloadPdf } from "@/components/studio/pdf/exportPdf";
import { Button, type ButtonSize } from "@/components/ui/Button";
import { cx } from "@/lib/cx";

import { exportPagePdf, type PdfSource } from "./publicPdf";

export interface PdfDownloadButtonProps {
  /** Where the PDF's data comes from: the published page, or (on the owner's preview) their project. */
  source: PdfSource;
  /** The label. Default "Download PDF" (Portfolio.dc.html:29); the phone bar says "Save PDF". */
  children?: string;
  /** Default `header`, the 44px portfolio header button. The phone bar uses `lg` (48px). */
  size?: ButtonSize;
  /** Stretch to the width of its container (the phone action bar). */
  fullWidth?: boolean;
  className?: string;
}

const MAKING = "Making PDF";
const FAILED = "The PDF was not made. Try again.";

/**
 * "Download PDF" on a project page: the outline pill of Portfolio.dc.html:29 and
 * MobilePortfolio.dc.html:43, as PrintButton draws it. One press makes the project's PDF in
 * its template in the browser (./publicPdf.ts) and downloads it. While it works it reads
 * "Making PDF" and ignores more presses (aria-disabled keeps it focusable); both labels hold
 * the width. Public pages have no toasts, so a polite live region says what happened: the
 * file downloaded (and any pictures left out), or that it failed, and the button then says
 * "Try again". Hidden in print. The visit recorder (VisitBeacon) counts the press as a PDF
 * download (data-notch-event).
 */
export function PdfDownloadButton({
  source,
  children = "Download PDF",
  size = "header",
  fullWidth = false,
  className,
}: PdfDownloadButtonProps) {
  const [state, setState] = useState<"idle" | "making" | "failed">("idle");
  const [message, setMessage] = useState("");

  async function run() {
    if (state === "making") return;
    setState("making");
    setMessage("");
    try {
      const file = await exportPagePdf(source);
      downloadPdf(file);
      setState("idle");
      setMessage(file.note ? `Downloaded ${file.fileName}. ${file.note}` : `Downloaded ${file.fileName}.`);
    } catch (error) {
      console.error(error);
      setState("failed");
      setMessage(FAILED);
    }
  }

  const label: ReactNode = state === "making" ? MAKING : state === "failed" ? "Try again" : children;

  return (
    <>
      <Button
        variant="outline"
        size={size}
        aria-disabled={state === "making" || undefined}
        data-notch-event="pdf_download"
        onClick={run}
        className={cx(fullWidth && "w-full", "print:hidden", className)}
      >
        <span className="grid">
          {[children, MAKING, "Try again"].map((text) => (
            <span key={text} aria-hidden="true" className="invisible col-start-1 row-start-1">
              {text}
            </span>
          ))}
          <span className="col-start-1 row-start-1 text-center">{label}</span>
        </span>
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {message}
      </span>
    </>
  );
}

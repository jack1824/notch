"use client";

import { useState } from "react";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { downloadPdf, type PdfFile } from "./exportPdf";

// A tool's "Export PDF" button (the portfolio generator, the tech pack builder): one press
// makes the PDF in the browser and downloads it. While it works the button reads "Making PDF"
// and ignores more presses (aria-disabled keeps it focusable). Then a toast, announced to
// screen readers, names the file downloaded, or says the PDF was not made, and the press can
// be tried again.

export interface PdfExportButtonProps {
  /** What the button says, e.g. "Export PDF". */
  label: string;
  /** Makes the file (./exportPdf.ts). */
  make: () => Promise<PdfFile>;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

export const PDF_FAILED = "The PDF was not made. Try again.";

const MAKING = "Making PDF";

export function PdfExportButton({ label, make, variant = "outline", size = "md", className }: PdfExportButtonProps) {
  const { toast } = useToast();
  const [making, setMaking] = useState(false);

  async function run() {
    if (making) return;
    setMaking(true);
    try {
      const file = await make();
      downloadPdf(file);
      toast({ title: `Downloaded ${file.fileName}`, description: file.note });
    } catch (error) {
      console.error(error);
      toast({ title: PDF_FAILED });
    } finally {
      setMaking(false);
    }
  }

  return (
    <Button variant={variant} size={size} aria-disabled={making || undefined} onClick={run} className={className}>
      {/* Both labels hold the width, so the header does not shift while it works. */}
      <span className="grid">
        <span aria-hidden="true" className="invisible col-start-1 row-start-1">
          {label}
        </span>
        <span aria-hidden="true" className="invisible col-start-1 row-start-1">
          {MAKING}
        </span>
        <span className="col-start-1 row-start-1 text-center">{making ? MAKING : label}</span>
      </span>
    </Button>
  );
}

"use client";

import type { ReactNode } from "react";

import { Button, type ButtonSize } from "@/components/ui/Button";
import { cx } from "@/lib/cx";

export interface PrintButtonProps {
  className?: string;
  /** The label. Default "Download PDF" (Portfolio.dc.html:29); the phone bar says "Save PDF". */
  children?: ReactNode;
  /** Default `header`, the 44px portfolio header button. The phone bar uses `lg` (48px). */
  size?: ButtonSize;
  /** Stretch to the width of its container (the phone action bar). */
  fullWidth?: boolean;
}

/**
 * "Download PDF" on a public portfolio: the outline pill of Portfolio.dc.html:29 and
 * MobilePortfolio.dc.html:42.
 *
 * On the portfolio home, which has no single project to make a PDF of, it opens the
 * browser's print dialog, whose "Save as PDF" destination gives a PDF of the page. A project
 * page downloads the project's own PDF instead (PdfDownloadButton). The header nav, these
 * buttons and the phone action bar are hidden in print, so the PDF holds only the work.
 */
export function PrintButton({
  className,
  children = "Download PDF",
  size = "header",
  fullWidth = false,
}: PrintButtonProps) {
  return (
    <Button
      variant="outline"
      size={size}
      onClick={() => window.print()}
      className={cx(fullWidth && "w-full", "print:hidden", className)}
    >
      {children}
    </Button>
  );
}

import { Button } from "@/components/ui/Button";
import { contactHref, hasContact } from "@/lib/contact";
import { cx } from "@/lib/cx";
import type { Profile } from "@/lib/types";

import { PdfDownloadButton } from "./PdfDownloadButton";
import { PrintButton } from "./PrintButton";
import type { PdfSource } from "./publicPdf";

export interface MobileActionBarProps {
  profile: Profile;
  /** Offer "Save PDF". Default true; off while nothing is published. */
  printable?: boolean;
  /** A project page's PDF ("Save PDF" makes it, PdfDownloadButton); without it the button prints. */
  pdf?: PdfSource;
  className?: string;
}

// Bar height: 1px rule + 12px + 48px buttons + 24px (MobilePortfolio.dc.html:42), plus the
// home indicator inset where the browser reports one.
const height = "h-[calc(85px+env(safe-area-inset-bottom))]";

// While the bar shows, the page keeps the bar's height plus 8px clear at the bottom when it
// scrolls a focused link into view, so a More work tile's title never lands under the bar.
const scrollClearance = "max-md:[:root:has(&)]:scroll-pb-[calc(93px+env(safe-area-inset-bottom))]";

/**
 * The phone action bar (MobilePortfolio.dc.html:42-45): "Save PDF" and "Get in touch",
 * fixed to the bottom of the window below 768px, where the header nav is hidden. Render it
 * last in PortfolioShell. It brings its own spacer, so the end of the page (the footer)
 * always scrolls clear of it. Hidden in print.
 *
 * It is the header's "Portfolio" nav on phones, so it is a nav landmark with the same name;
 * the two never show at once (the header nav from 768px, the bar below).
 *
 * "Get in touch" is left out when the student has no contact details yet, rather than
 * leading to an empty footer; "Save PDF" then takes the whole bar. With neither (nothing
 * published, no contact details) there is no bar.
 */
export function MobileActionBar({ profile, printable = true, pdf, className }: MobileActionBarProps) {
  if (!printable && !hasContact(profile)) return null;
  return (
    <>
      <div aria-hidden="true" className={cx("shrink-0 md:hidden print:hidden", height)} />
      <nav
        aria-label="Portfolio"
        className={cx(
          // z-20 keeps the bar above the project page's sticky chapter nav as it scrolls by.
          "fixed inset-x-0 bottom-0 z-20 flex gap-2.5 border-t border-line-soft bg-portfolio px-4 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] md:hidden print:hidden",
          scrollClearance,
          className,
        )}
      >
        {printable &&
          (pdf ? (
            <PdfDownloadButton source={pdf} size="lg" fullWidth className="flex-1">
              Save PDF
            </PdfDownloadButton>
          ) : (
            <PrintButton size="lg" fullWidth className="flex-1">
              Save PDF
            </PrintButton>
          ))}
        {hasContact(profile) && (
          <Button asChild variant="dark" size="lg" className="w-full flex-1">
            <a href={contactHref(profile)}>Get in touch</a>
          </Button>
        )}
      </nav>
    </>
  );
}

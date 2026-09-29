import { Button } from "@/components/ui/Button";
import { contactHref } from "@/lib/contact";
import { cx } from "@/lib/cx";
import type { Profile } from "@/lib/types";

import { hasContact } from "./PortfolioFooter";
import { PrintButton } from "./PrintButton";

export interface MobileActionBarProps {
  profile: Profile;
  className?: string;
}

// Bar height: 1px rule + 12px + 48px buttons + 24px (MobilePortfolio.dc.html:40), plus the
// home indicator inset where the browser reports one.
const height = "h-[calc(85px+env(safe-area-inset-bottom))]";

/**
 * The phone action bar (MobilePortfolio.dc.html:40-43): "Save PDF" and "Get in touch",
 * fixed to the bottom of the window below 768px, where the header nav is hidden. Render it
 * last in PortfolioShell. It brings its own spacer, so the end of the page (the footer)
 * always scrolls clear of it. Hidden in print.
 *
 * "Get in touch" is left out when the student has no contact details yet, rather than
 * leading to an empty footer; "Save PDF" then takes the whole bar.
 */
export function MobileActionBar({ profile, className }: MobileActionBarProps) {
  return (
    <>
      <div aria-hidden="true" className={cx("shrink-0 md:hidden print:hidden", height)} />
      <div
        className={cx(
          // z-20 keeps the bar above the project page's sticky chapter nav as it scrolls by.
          "fixed inset-x-0 bottom-0 z-20 flex gap-2.5 border-t border-line-soft bg-portfolio px-4 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] md:hidden print:hidden",
          className,
        )}
      >
        <PrintButton size="lg" fullWidth className="flex-1">
          Save PDF
        </PrintButton>
        {hasContact(profile) && (
          <Button asChild variant="dark" size="lg" className="w-full flex-1">
            <a href={contactHref(profile)}>Get in touch</a>
          </Button>
        )}
      </div>
    </>
  );
}

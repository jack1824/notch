import { Fragment, type ComponentProps } from "react";
import Link from "next/link";

import { contactItems } from "@/lib/contact";
import { cx } from "@/lib/cx";
import type { Profile } from "@/lib/types";

export interface PortfolioFooterProps extends ComponentProps<"footer"> {
  profile: Profile;
}

const linkClasses = "touch-target transition-colors hover:text-indigo";

/**
 * The portfolio footer (Portfolio.dc.html:120-123) and the target of "Get in touch" when
 * there is no email to write to (id="contact"). Contact details on the left, "Made with
 * Notch" on the right: the only Notch branding on a public portfolio (docs/SCREENS.md, 2).
 *
 * It pushes itself to the bottom of PortfolioShell (mt-auto) and keeps 88px above its rule
 * (64px on phones), so a short page still ends at the bottom of the window. The rule runs
 * the full width, as in the mockup; the content keeps the 1440 column. On phones it stacks,
 * and MobileActionBar keeps its own space below it.
 */
export function PortfolioFooter({ profile, className, ...props }: PortfolioFooterProps) {
  const items = contactItems(profile);

  return (
    <footer id="contact" {...props} className={cx("mt-auto pt-16 md:pt-22", className)}>
      <div className="border-t border-line-soft">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start gap-3 p-5 md:flex-row md:items-center md:justify-between md:gap-10 md:px-20 md:py-10">
          {items.length > 0 && (
            <p className="text-15 break-words">
              {items.map((item, index) => (
                <Fragment key={item.label}>
                  {index > 0 && <span aria-hidden="true">{" | "}</span>}
                  {item.href ? (
                    <a href={item.href} className={linkClasses}>
                      {item.label}
                    </a>
                  ) : (
                    <span>{item.label}</span>
                  )}
                </Fragment>
              ))}
            </p>
          )}
          <Link href="/" className={cx("text-13 text-chalk md:ml-auto", linkClasses)}>
            Made with Notch
          </Link>
        </div>
      </div>
    </footer>
  );
}

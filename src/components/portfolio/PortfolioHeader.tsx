import type { ComponentProps } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/Button";
import { contactHref } from "@/lib/contact";
import { cx } from "@/lib/cx";
import type { Profile } from "@/lib/types";

import { hasContact } from "./PortfolioFooter";
import { PrintButton } from "./PrintButton";

export interface PortfolioHeaderProps extends ComponentProps<"header"> {
  profile: Profile;
  /** Link the name to the portfolio home, for pages below it (the project page). */
  linkName?: boolean;
  /**
   * Show the Work and About links. Default true; off when the portfolio has no published
   * work yet, so the header never links to sections that are not there.
   */
  sectionLinks?: boolean;
}

// Work and About: 44px text links, 15px 500, padded 0 18 (Portfolio.dc.html:27-28).
const textLink =
  "inline-flex h-11 items-center px-4.5 text-15 font-medium text-ink transition-colors hover:text-indigo";

/**
 * The top of a public portfolio (Portfolio.dc.html:21-32, MobilePortfolio.dc.html:21-24):
 * the student's name as the page's h1 in Display L serif, the bio, and the portfolio's own
 * nav (Work, About, Download PDF, Get in touch). No Notch header on this surface.
 *
 * Name and bio on the left and the nav at the top right from 1280px, as in the mockup;
 * below that the nav moves under the bio, and on phones it is replaced by MobileActionBar.
 * The nav is hidden in print.
 */
export function PortfolioHeader({
  profile,
  linkName = false,
  sectionLinks = true,
  className,
  ...props
}: PortfolioHeaderProps) {
  const home = `/${profile.username}`;
  const bio = profile.bio.trim();

  return (
    <header
      {...props}
      className={cx(
        "mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-5 pt-7 pb-4 md:px-20 md:pt-14 md:pb-12 xl:flex-row xl:items-start xl:justify-between xl:gap-10",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-2 md:gap-3.5">
        <h1 className="font-serif text-48 md:text-88">
          {linkName ? (
            <Link href={home} className="transition-colors hover:text-indigo">
              {profile.full_name}
            </Link>
          ) : (
            profile.full_name
          )}
        </h1>
        {bio && (
          <p className="max-w-[540px] text-15 text-ink-2 md:text-18">{bio}</p>
        )}
      </div>

      <nav
        aria-label="Portfolio"
        className="-ml-4.5 hidden shrink-0 items-center gap-3 md:flex xl:ml-0 xl:pt-4.5 print:hidden"
      >
        {sectionLinks && (
          <>
            <Link href={`${home}#work`} className={textLink}>
              Work
            </Link>
            <Link href={`${home}#about`} className={textLink}>
              About
            </Link>
          </>
        )}
        <PrintButton />
        {hasContact(profile) && (
          <Button asChild variant="dark" size="header">
            <a href={contactHref(profile)}>Get in touch</a>
          </Button>
        )}
      </nav>
    </header>
  );
}

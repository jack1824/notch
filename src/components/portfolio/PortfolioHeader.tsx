import type { ComponentProps } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/Button";
import { contactHref, hasContact } from "@/lib/contact";
import { cx } from "@/lib/cx";
import { aboutFacts } from "@/lib/profile";
import type { Profile } from "@/lib/types";

import { PdfDownloadButton } from "./PdfDownloadButton";
import { PrintButton } from "./PrintButton";
import type { PdfSource } from "./publicPdf";

export interface PortfolioHeaderProps extends ComponentProps<"header"> {
  profile: Profile;
  /** Link the name to the portfolio home, for pages below it (the project page). */
  linkName?: boolean;
  /**
   * Show the Work and About links. Default true; off when the portfolio has no published
   * work yet, so the header never links to sections that are not there. About also needs
   * the facts that make an About section (aboutFacts).
   */
  sectionLinks?: boolean;
  /** Show "Download PDF". Default true; off while nothing is published (the PDF would be empty). */
  printable?: boolean;
  /**
   * A project page's PDF: "Download PDF" makes the project's own PDF in its template
   * (PdfDownloadButton). Without it the button prints the page (the portfolio home).
   */
  pdf?: PdfSource;
}

// Work and About: 44px text links, 15px 500, padded 0 18 (Portfolio.dc.html:27-28).
const textLink =
  "inline-flex h-11 items-center px-4.5 text-15 font-medium text-ink transition-colors hover:text-indigo";

// The two pills keep the mockup's own padding and weight, which differ from the shared
// header size (24px, 600): "Download PDF" 18px at 500, "Get in touch" 20px at 600
// (Portfolio.dc.html:29-30). Important, so they win over the size's classes.
const pdfPill = "px-4.5! font-medium!";
const contactPill = "px-5!";

/**
 * The top of a public portfolio (Portfolio.dc.html:21-32, MobilePortfolio.dc.html:21-24):
 * the student's name as the page's h1 in Display L serif, the bio, and the portfolio's own
 * nav (Work, About, Download PDF, Get in touch). No Notch header on this surface.
 *
 * Name and bio on the left and the nav at the top right from 1280px, as in the mockup;
 * below that the nav moves under the bio, and on phones it is replaced by MobileActionBar.
 * The nav is hidden in print.
 *
 * Opens with a "Skip to content" link to <main id="main">, visible when focused. On the
 * portfolio itself Work and About are plain anchors, so following one moves keyboard focus
 * to the section (a client-side Link to the same page leaves it in the header); on a
 * project page they are Links back to the portfolio.
 */
export function PortfolioHeader({
  profile,
  linkName = false,
  sectionLinks = true,
  printable = true,
  pdf,
  className,
  ...props
}: PortfolioHeaderProps) {
  const home = `/${profile.username}`;
  const bio = profile.bio.trim();
  const showAbout = sectionLinks && aboutFacts(profile).length > 0;

  const sectionLink = (hash: "work" | "about", label: string) =>
    linkName ? (
      <Link href={`${home}#${hash}`} className={textLink}>
        {label}
      </Link>
    ) : (
      <a href={`#${hash}`} className={textLink}>
        {label}
      </a>
    );

  return (
    <header
      {...props}
      className={cx(
        "relative mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-5 pt-7 pb-4 md:px-20 md:pt-14 md:pb-12 xl:flex-row xl:items-start xl:justify-between xl:gap-10",
        className,
      )}
    >
      {/* Visually hidden until focused, then an ink pill above the name. */}
      <div className="absolute top-2 left-5 z-10 md:left-20">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:inline-flex focus:h-11 focus:items-center focus:rounded-full focus:bg-ink focus:px-5 focus:text-15 focus:font-medium focus:whitespace-nowrap focus:text-on-ink"
        >
          Skip to content
        </a>
      </div>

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
        {sectionLinks && sectionLink("work", "Work")}
        {showAbout && sectionLink("about", "About")}
        {printable && (pdf ? <PdfDownloadButton source={pdf} className={pdfPill} /> : <PrintButton className={pdfPill} />)}
        {hasContact(profile) && (
          <Button asChild variant="dark" size="header" className={contactPill}>
            <a href={contactHref(profile)}>Get in touch</a>
          </Button>
        )}
      </nav>
    </header>
  );
}

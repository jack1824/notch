import type { ComponentProps } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { cx } from "@/lib/cx";
import { MobileMenu, type NavLink } from "./MobileMenu";

// The marketing header (Main.dc.html:27-42; docs/SCREENS.md, Homepage 1): 84px tall, 64px
// sides, a line under it. Logo, then the four nav links (15px 500 ink, 36px apart, indigo on
// hover), then "Log in" and the primary "Start your portfolio", 20px apart.
//
// The full row needs about 950px, so it shows from lg (1024). Between md and lg the nav
// links move into the menu and "Log in" and the primary button stay; under md (phones) the
// header is the logo and the 44px menu button, and the menu sheet holds everything.
//
// The page renders <main id="main"> for the skip link.

const NAV_LINKS: NavLink[] = [
  { label: "For students", href: "/aditirao" },
  { label: "For brands", href: "#brands" },
  { label: "Tools", href: "#tools" },
  { label: "Graduate show", href: "#show" },
];

const LINK_CLASS =
  "touch-target text-15 leading-[normal] font-medium text-ink transition-colors hover:text-indigo";

export type SiteHeaderProps = Omit<ComponentProps<"header">, "children">;

export function SiteHeader({ className, ...props }: SiteHeaderProps) {
  return (
    <header {...props} className={cx("relative border-b border-line", className)}>
      {/* Visually hidden until focused, then a pill over the logo. */}
      <div className="absolute top-2.5 left-5 z-10 md:top-5 md:left-16">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:inline-flex focus:h-11 focus:items-center focus:rounded-full focus:bg-ink focus:px-5 focus:text-15 focus:font-medium focus:whitespace-nowrap focus:text-on-ink"
        >
          Skip to content
        </a>
      </div>

      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 md:h-21 md:px-16">
        <Logo />

        <nav aria-label="Main" className="max-lg:hidden">
          <ul className="flex items-center gap-9">
            {NAV_LINKS.map(({ label, href }) => (
              <li key={href}>
                {href.startsWith("#") ? (
                  <a href={href} className={LINK_CLASS}>
                    {label}
                  </a>
                ) : (
                  <Link href={href} className={LINK_CLASS}>
                    {label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-5">
          <Link href="/login" className={cx(LINK_CLASS, "max-md:hidden")}>
            Log in
          </Link>
          <Button asChild size="header" className="max-md:hidden">
            <Link href="/login">Start your portfolio</Link>
          </Button>
          <MobileMenu links={NAV_LINKS} className="lg:hidden" />
        </div>
      </div>
    </header>
  );
}

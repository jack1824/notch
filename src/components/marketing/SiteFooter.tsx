import type { ComponentProps } from "react";
import Link from "next/link";

import { cx } from "@/lib/cx";

// The marketing footer (Main.dc.html:258-266): 48px 64px padding under a line, the serif
// "Notch" wordmark alone (no mark) linking home, and the footer nav in 14px ink-2, 28px
// apart. The mockup's "Privacy" link is left out until a privacy page exists. On phones
// the nav wraps under the wordmark.

const LINKS = [
  { label: "Graduate show", href: "#show" },
  { label: "For brands", href: "#brands" },
  { label: "Tools", href: "#tools" },
] as const;

export type SiteFooterProps = Omit<ComponentProps<"footer">, "children">;

export function SiteFooter({ className, ...props }: SiteFooterProps) {
  return (
    <footer {...props} className={cx("border-t border-line", className)}>
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-10 gap-y-5 px-5 py-12 md:px-16">
        {/* line-height normal, as the mockup sets it, gives the footer its 134px height. */}
        <Link
          href="/"
          aria-label="Notch home"
          className="touch-target font-serif text-28 leading-[normal] text-ink"
        >
          Notch
        </Link>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-7 gap-y-3">
            {LINKS.map(({ label, href }) => (
              <li key={href}>
                <a
                  href={href}
                  className="touch-target text-14 leading-[normal] text-ink-2 transition-colors hover:text-indigo"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}

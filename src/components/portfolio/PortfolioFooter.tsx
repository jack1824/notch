import { Fragment, type ComponentProps } from "react";
import Link from "next/link";

import { contactHref, socialLinks } from "@/lib/contact";
import { cx } from "@/lib/cx";
import type { Profile } from "@/lib/types";

type ContactProfile = Pick<Profile, "contact_email" | "instagram" | "linkedin">;

interface ContactItem {
  label: string;
  /** Null when the field still holds a mockup placeholder ("aditi@[email]", "[instagram]"). */
  href: string | null;
}

/**
 * The footer's contact line, in the mockup's order: the email, then Instagram and LinkedIn
 * (Portfolio.dc.html:121). Real values are links. A placeholder shows as written, as the
 * mockup does ("aditi@[email]  |  Instagram  |  LinkedIn"), and never becomes a broken link.
 * Empty fields are left out.
 */
export function contactItems(profile: ContactProfile): ContactItem[] {
  const items: ContactItem[] = [];

  const email = profile.contact_email?.trim();
  const mailto = contactHref(profile);
  if (email) items.push({ label: email, href: mailto.startsWith("mailto:") ? mailto : null });

  const links = socialLinks(profile);
  const socials = [
    { label: "Instagram", value: profile.instagram },
    { label: "LinkedIn", value: profile.linkedin },
  ] as const;
  for (const { label, value } of socials) {
    const link = links.find((candidate) => candidate.label === label);
    if (link) items.push({ label, href: link.href });
    else if (value?.trim()) items.push({ label, href: null });
  }

  return items;
}

/** Whether "Get in touch" has anything to lead to (an email or a social profile). */
export function hasContact(profile: ContactProfile): boolean {
  return contactItems(profile).length > 0;
}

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

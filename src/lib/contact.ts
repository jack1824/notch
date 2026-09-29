import type { Profile } from "./types";

// Contact links on a public portfolio. Profile fields may still hold the mockups' bracketed
// placeholders ("aditi@[email]", "[instagram]"), which must never become broken links.

const PLACEHOLDER = /\[[^\]]*\]/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A real value, or null for empty fields and bracketed placeholders. */
function real(value: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed && !PLACEHOLDER.test(trimmed) ? trimmed : null;
}

/** "Get in touch": a mailto link when there is a real address, else the footer contacts. */
export function contactHref(profile: Pick<Profile, "contact_email">): string {
  const email = real(profile.contact_email);
  return email && EMAIL.test(email) ? `mailto:${email}` : "#contact";
}

/** Instagram and LinkedIn links, only for real handles and URLs. */
export function socialLinks(
  profile: Pick<Profile, "instagram" | "linkedin">,
): { label: "Instagram" | "LinkedIn"; href: string }[] {
  const links: { label: "Instagram" | "LinkedIn"; href: string }[] = [];
  const instagram = real(profile.instagram);
  if (instagram) {
    links.push({
      label: "Instagram",
      href: instagram.startsWith("http")
        ? instagram
        : `https://instagram.com/${instagram.replace(/^@/, "")}`,
    });
  }
  const linkedin = real(profile.linkedin);
  if (linkedin) {
    links.push({
      label: "LinkedIn",
      href: linkedin.startsWith("http") ? linkedin : `https://www.linkedin.com/in/${linkedin}`,
    });
  }
  return links;
}

type ContactProfile = Pick<Profile, "contact_email" | "instagram" | "linkedin">;

export interface ContactItem {
  label: string;
  /** Null when the field still holds a mockup placeholder ("aditi@[email]", "[instagram]"). */
  href: string | null;
}

/**
 * The portfolio footer's contact line, in the mockup's order: the email, then Instagram and
 * LinkedIn (Portfolio.dc.html:121). Real values are links. A placeholder shows as written, as
 * the mockup does ("aditi@[email]  |  Instagram  |  LinkedIn"), and never becomes a broken
 * link. Empty fields are left out.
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

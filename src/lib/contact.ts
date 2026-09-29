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

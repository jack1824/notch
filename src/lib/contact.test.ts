import { describe, expect, it } from "vitest";
import { contactHref, contactItems, hasContact, socialLinks } from "./contact";
import { aditi } from "./mock";

describe("contactHref", () => {
  it("links a real address and never a placeholder", () => {
    expect(contactHref({ contact_email: "aditi@example.com" })).toBe("mailto:aditi@example.com");
    expect(contactHref({ contact_email: "aditi@[email]" })).toBe("#contact");
    expect(contactHref({ contact_email: null })).toBe("#contact");
    expect(contactHref({ contact_email: "not an email" })).toBe("#contact");
  });
});

describe("socialLinks", () => {
  it("builds links for real handles and skips placeholders", () => {
    expect(socialLinks({ instagram: "[instagram]", linkedin: "[linkedin]" })).toEqual([]);
    expect(socialLinks({ instagram: "@aditi.makes", linkedin: "aditirao" })).toEqual([
      { label: "Instagram", href: "https://instagram.com/aditi.makes" },
      { label: "LinkedIn", href: "https://www.linkedin.com/in/aditirao" },
    ]);
    expect(socialLinks({ instagram: null, linkedin: "https://linkedin.com/in/x" })).toEqual([
      { label: "LinkedIn", href: "https://linkedin.com/in/x" },
    ]);
  });
});

describe("contactItems", () => {
  it("shows placeholders as written and never links them", () => {
    expect(contactItems(aditi)).toEqual([
      { label: "aditi@[email]", href: null },
      { label: "Instagram", href: null },
      { label: "LinkedIn", href: null },
    ]);
    expect(hasContact(aditi)).toBe(true);
  });

  it("puts the email first, then the social links", () => {
    const profile = {
      contact_email: " aditi@example.com ",
      instagram: "@aditi.makes",
      linkedin: "aditirao",
    };
    expect(contactItems(profile)).toEqual([
      { label: "aditi@example.com", href: "mailto:aditi@example.com" },
      { label: "Instagram", href: "https://instagram.com/aditi.makes" },
      { label: "LinkedIn", href: "https://www.linkedin.com/in/aditirao" },
    ]);
    expect(hasContact(profile)).toBe(true);
  });

  it("leaves out empty fields", () => {
    const empty = { contact_email: null, instagram: "  ", linkedin: null };
    expect(contactItems(empty)).toEqual([]);
    expect(hasContact(empty)).toBe(false);
  });
});

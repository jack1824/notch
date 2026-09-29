import { describe, expect, it } from "vitest";
import { contactHref, socialLinks } from "./contact";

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

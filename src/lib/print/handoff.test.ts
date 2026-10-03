import { describe, expect, it } from "vitest";
import {
  buildHandoffMessage,
  buildHandoffSubject,
  emailLink,
  findPlaceholders,
  prepareHandoff,
  whatsappLink,
  type FabricHandoff,
  type PaperHandoff,
} from "./handoff";
import { isPlaceholderPartner, partnerMetaParts, partnersFor, PLACEHOLDER_PARTNERS } from "./partners";
import type { PrintPartner } from "./types";

/** The mockup's fabric send (PrintStudio.dc.html:118). */
const MOCKUP_FABRIC: FabricHandoff = {
  medium: "fabric",
  studentName: "Aditi Rao",
  fabric: "cotton khadi",
  tileWidthCm: 28,
  tileHeightCm: 28,
};

/** The mockup's paper send. */
const MOCKUP_PAPER: PaperHandoff = { medium: "paper", preset: "a3_jury_board", studentName: "Aditi Rao" };

describe("buildHandoffMessage", () => {
  it("reproduces the mockup's fabric message from the settings", () => {
    expect(buildHandoffMessage(MOCKUP_FABRIC)).toBe(
      "Hi, I would like 1 m digitally printed on cotton khadi, 44 inch width. Tile 28 x 28 cm, repeat file attached (PNG, 300 DPI, RGB). Name: Aditi Rao.",
    );
  });

  it("reproduces the mockup's paper message from the preset", () => {
    expect(buildHandoffMessage(MOCKUP_PAPER)).toBe(
      "Hi, please print 1 copy of the attached A3 board on 250 gsm matte, landscape, trimmed to size. PDF with fonts embedded. Name: Aditi Rao.",
    );
  });

  it("says the repeat layout the printer has to set", () => {
    const message = (layout: FabricHandoff["layout"], extra: Partial<FabricHandoff> = {}) =>
      buildHandoffMessage({ ...MOCKUP_FABRIC, layout, ...extra });
    expect(message("half_drop")).toContain("Tile 28 x 28 cm in a half-drop repeat, file attached (PNG, 300 DPI, RGB).");
    expect(message("brick")).toContain("in a brick repeat, file attached");
    expect(message("mirror")).toContain("in a mirror repeat, file attached");
    expect(message("custom", { offsetYPct: 100 / 3 })).toContain("Tile 28 x 28 cm with a 33.3% drop, file attached");
    expect(message("custom", { offsetXPct: 25 })).toContain("with a 25% step, file attached");
    expect(message("custom")).toContain("Tile 28 x 28 cm, repeat file attached");
  });

  it("names the tile and layout a straight-repeat block holds", () => {
    const blockOf = { tileWidthCm: 28, tileHeightCm: 28, layout: "half_drop" as const, offsetYPct: 50 };
    const message = buildHandoffMessage({ ...MOCKUP_FABRIC, tileWidthCm: 56, layout: "straight", blockOf });
    expect(message).toContain(
      "Tile 56 x 28 cm (28 x 28 cm tiles in a half-drop, set out to repeat straight), repeat file attached (PNG, 300 DPI, RGB).",
    );
    // A straight repeat is its own block: nothing to add.
    expect(buildHandoffMessage({ ...MOCKUP_FABRIC, blockOf: { ...blockOf, layout: "straight" } })).toContain(
      "Tile 28 x 28 cm, repeat file attached",
    );
  });

  it("carries the real specs: length, width, method, file and color mode", () => {
    expect(
      buildHandoffMessage({
        ...MOCKUP_FABRIC,
        quantityM: 2.5,
        fabricWidthCm: 147,
        tileWidthCm: 36.75,
        tileHeightCm: 40,
        fileType: "image/tiff",
        dpi: 150,
        colorMode: "cmyk",
      }),
    ).toBe(
      "Hi, I would like 2.5 m digitally printed on cotton khadi, 58 inch width. Tile 36.8 x 40 cm, repeat file attached (TIFF, 150 DPI, CMYK). Name: Aditi Rao.",
    );
    expect(buildHandoffMessage({ ...MOCKUP_FABRIC, method: "screen", colorCount: 3, fabricWidthCm: 120 })).toContain(
      "1 m screen printed in 3 colors on cotton khadi, 120 cm width.",
    );
    expect(buildHandoffMessage({ ...MOCKUP_FABRIC, method: "screen" })).toContain("1 m screen printed on cotton khadi");
  });

  it("keeps bracketed placeholders for anything not given, never inventing details", () => {
    const message = buildHandoffMessage({
      medium: "fabric",
      studentName: "  ",
      fabric: null,
      quantityM: 0,
      tileWidthCm: 0,
      tileHeightCm: 28,
    });
    expect(message).toBe(
      "Hi, I would like [length] m digitally printed on [fabric], 44 inch width. Tile [tile size], repeat file attached (PNG, 300 DPI, RGB). Name: [Your name].",
    );
    expect(findPlaceholders(message)).toEqual(["[length]", "[fabric]", "[tile size]", "[Your name]"]);
    expect(buildHandoffMessage({ medium: "paper", preset: "a4_portfolio", studentName: null })).toContain("on [paper], landscape");
  });

  it("covers copies, pages, bleed, orientation and stock on paper", () => {
    expect(
      buildHandoffMessage({
        medium: "paper",
        preset: "a4_portfolio",
        studentName: "Kabir Menon",
        copies: 2,
        pages: 24,
        paper: "170 gsm silk",
        bleedMm: 3,
      }),
    ).toBe(
      "Hi, please print 2 copies of the attached A4 portfolio (24 pages) on 170 gsm silk, landscape, with 3 mm bleed, trimmed to size. PDF with fonts embedded. Name: Kabir Menon.",
    );
    expect(buildHandoffMessage({ ...MOCKUP_PAPER, orientation: "portrait", pages: 1 })).toContain("the attached A3 board on 250 gsm matte, portrait,");
    expect(() => buildHandoffMessage({ medium: "paper", preset: "fabric_sample", studentName: "Aditi Rao" })).toThrow(/fabric/);
  });

  it("puts a share link on its own last line and says linked below", () => {
    const url = "https://notch.example/s/abc123";
    expect(buildHandoffMessage({ ...MOCKUP_FABRIC, shareUrl: url })).toBe(
      `Hi, I would like 1 m digitally printed on cotton khadi, 44 inch width. Tile 28 x 28 cm, repeat file linked below (PNG, 300 DPI, RGB). Name: Aditi Rao.\n${url}`,
    );
    expect(buildHandoffMessage({ ...MOCKUP_PAPER, shareUrl: url })).toBe(
      `Hi, please print 1 copy of the A3 board linked below on 250 gsm matte, landscape, trimmed to size. PDF with fonts embedded. Name: Aditi Rao.\n${url}`,
    );
  });
});

describe("links and subjects", () => {
  it("builds a WhatsApp link from the digits of the number, or none", () => {
    expect(whatsappLink("Hi, 1 m & more", "+91 98400-00000")).toBe("https://wa.me/919840000000?text=Hi%2C%201%20m%20%26%20more");
    expect(whatsappLink("Hi")).toBe("https://wa.me/?text=Hi");
  });

  it("builds a mailto link, CRLF line breaks, and drops an unusable address", () => {
    expect(emailLink("Hi\nthere", "Print request", "shop@example.com")).toBe(
      "mailto:shop@example.com?subject=Print%20request&body=Hi%0D%0Athere",
    );
    expect(emailLink("Hi", "S", "not an email?cc=x@y.z")).toBe("mailto:?subject=S&body=Hi");
  });

  it("writes plain subjects", () => {
    expect(buildHandoffSubject(MOCKUP_FABRIC)).toBe("Print request: 1 m on cotton khadi");
    expect(buildHandoffSubject(MOCKUP_PAPER)).toBe("Print request: 1 copy of an A3 board");
    expect(buildHandoffSubject({ medium: "paper", preset: "tech_pack", studentName: null })).toBe("Print request: 1 copy of an A4 tech pack");
    expect(buildHandoffSubject({ ...MOCKUP_PAPER, copies: 3 })).toBe("Print request: 3 copies of the A3 board");
    expect(buildHandoffSubject({ ...MOCKUP_PAPER, copies: 1.5 })).toBe("Print request: the A3 board");
    expect(buildHandoffMessage({ ...MOCKUP_PAPER, copies: 1.5 })).toContain("please print [copies] of the attached A3 board");
  });
});

describe("prepareHandoff and partners", () => {
  const partner: PrintPartner = {
    id: "p1",
    name: "Test Print Works",
    city: "Chennai",
    type: "textile",
    services: ["from 1 m"],
    contact: { whatsapp: "+91 90000 00000", email: "hello@example.com" },
    notes: null,
    active: true,
  };

  it("uses the partner's contacts, or the mockup's placeholder name when none is picked", () => {
    const bundle = prepareHandoff(MOCKUP_FABRIC, partner);
    expect(bundle.partnerName).toBe("Test Print Works");
    expect(bundle.whatsappUrl.startsWith("https://wa.me/919000000000?text=Hi%2C%20I%20would%20like")).toBe(true);
    expect(bundle.emailUrl.startsWith("mailto:hello@example.com?subject=Print%20request")).toBe(true);
    expect(bundle.placeholders).toEqual([]);

    expect(prepareHandoff(MOCKUP_FABRIC, null).partnerName).toBe("[Digital textile printer]");
    expect(prepareHandoff(MOCKUP_PAPER, null)).toMatchObject({ partnerName: "[Paper print shop]", whatsappUrl: expect.stringMatching(/^https:\/\/wa\.me\/\?text=/) });
  });

  it("offers active partners of the right kind, falling back to the mockup's placeholders", () => {
    expect(partnersFor([], "textile").map((p) => p.name)).toEqual(["[Digital textile printer]", "[Second textile printer]"]);
    expect(partnersFor([], "paper").map((p) => p.name)).toEqual(["[Paper print shop]", "[Second print shop]"]);
    const inactive = { ...partner, id: "p2", name: "Closed Shop", active: false };
    const paper = { ...partner, id: "p3", name: "Paper Place", type: "paper" as const };
    const elsewhere = { ...partner, id: "p4", name: "Bengaluru Prints", city: "Bengaluru" };
    expect(partnersFor([partner, inactive, paper, elsewhere], "textile").map((p) => p.name)).toEqual(["Bengaluru Prints", "Test Print Works"]);
    expect(partnersFor([partner, inactive, paper, elsewhere], "textile", "chennai").map((p) => p.name)).toEqual(["Test Print Works"]);
  });

  it("never offers a placeholder row as a partner, nor ties the placeholders to a city", () => {
    const stored = PLACEHOLDER_PARTNERS.map((placeholder) => ({ ...placeholder, city: "Chennai" }));
    // A student in Pune, or with no city: the placeholders, with no city on them.
    for (const city of ["Pune", undefined]) {
      const offered = partnersFor(stored, "textile", city);
      expect(offered.map((p) => p.name)).toEqual(["[Digital textile printer]", "[Second textile printer]"]);
      expect(offered.every((p) => p.city === "")).toBe(true);
    }
    // A real partner in the student's city comes first, alone.
    expect(partnersFor([...stored, partner], "textile", "Chennai").map((p) => p.name)).toEqual(["Test Print Works"]);
  });

  it("keeps placeholder partners as placeholders, in a plain area with no NIFT", () => {
    for (const placeholder of PLACEHOLDER_PARTNERS) {
      expect(isPlaceholderPartner(placeholder)).toBe(true);
      expect(JSON.stringify(placeholder)).not.toMatch(/NIFT/i);
    }
    expect(isPlaceholderPartner(partner)).toBe(false);
    expect(partnerMetaParts(PLACEHOLDER_PARTNERS[0])).toEqual(["from 1 m"]);
    expect(partnerMetaParts(partner)[0]).toBe(partner.city);
  });
});

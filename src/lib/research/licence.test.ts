import { describe, expect, it } from "vitest";
import { isHotlinkable, licenceFromShortName, licenceFromUri, saveViaFor } from "./licence";

describe("licences", () => {
  it("read rights URIs", () => {
    expect(licenceFromUri("http://creativecommons.org/publicdomain/zero/1.0/")).toMatchObject({ code: "CC0", imageUse: "open" });
    expect(licenceFromUri("https://creativecommons.org/licenses/by-nc-sa/4.0/")).toMatchObject({ code: "CC-BY-NC-SA", label: "CC BY-NC-SA 4.0, non-commercial, share alike", imageUse: "non_commercial" });
    expect(licenceFromUri("http://rightsstatements.org/vocab/InC/1.0/")).toMatchObject({ code: "InC", imageUse: "view_only" });
    expect(licenceFromUri("https://example.org/terms").code).toBe("unknown");
  });

  it("read short names", () => {
    expect(licenceFromShortName("CC BY-SA 4.0")).toMatchObject({ code: "CC-BY-SA", label: "CC BY-SA 4.0, credit and share alike" });
    expect(licenceFromShortName("Public domain").code).toBe("PDM");
    expect(licenceFromShortName("cc by 2.0").code).toBe("CC-BY");
    expect(licenceFromShortName("All rights reserved").code).toBe("unknown");
  });

  it("decide how a save keeps the picture, by source and licence", () => {
    expect(saveViaFor("vam", "museum_terms", true)).toBe("page_preview");
    expect(saveViaFor("met", "CC0", true)).toBe("api_image");
    expect(saveViaFor("met", "InC", false)).toBe("link_only");
    expect(saveViaFor("commons", "CC-BY-SA", true)).toBe("api_image");
    expect(saveViaFor("crossref", "CC-BY", false)).toBe("link_only");
    expect(saveViaFor("web", "unknown", false)).toBe("page_preview");
  });

  it("let cards load pictures from allowlisted https hosts only", () => {
    expect(isHotlinkable("https://framemark.vam.ac.uk/collections/x/full/!800,800/0/default.jpg")).toBe(true);
    expect(isHotlinkable("http://framemark.vam.ac.uk/x.jpg")).toBe(false);
    expect(isHotlinkable("https://evil.example/x.jpg")).toBe(false);
  });
});

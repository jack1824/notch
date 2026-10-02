import { describe, expect, it } from "vitest";
import {
  backingFor,
  contrastRatio,
  CREDIT_TEXT,
  fitTitle,
  lineRect,
  MIN_CONTRAST,
  OVERLAY_INK,
  overlayLayout,
  padRect,
  PLATE,
  plateRect,
  regionStats,
  relativeLuminance,
  toneFor,
  wrapText,
  type Measure,
  type OverlayLine,
} from "./overlay";

// Every character half its font size wide: easy to reason about.
const measure: Measure = (text, size) => text.length * size * 0.5;

describe("wrapText", () => {
  const width = (text: string) => text.length * 10;

  it("breaks between words", () => {
    expect(wrapText("Monsoon reworked in khadi", 100, width)).toEqual(["Monsoon", "reworked", "in khadi"]);
  });

  it("keeps a short text on one line and drops extra spaces", () => {
    expect(wrapText("  Monsoon   ", 100, width)).toEqual(["Monsoon"]);
    expect(wrapText("", 100, width)).toEqual([]);
  });

  it("breaks a word too long for a line", () => {
    expect(wrapText("Supercalifragilistic", 100, width)).toEqual(["Supercalif", "ragilistic"]);
  });
});

describe("fitTitle", () => {
  it("takes the largest size that fits in two lines", () => {
    // 200px column: 34px type fits 11 characters a line.
    expect(fitTitle("Monsoon", false, 200, 1, measure)).toEqual({ size: 34, lines: ["Monsoon"] });
    expect(fitTitle("Monsoon reworked", false, 200, 1, measure).size).toBe(34);
    expect(fitTitle("Monsoon reworked khadi", false, 200, 1, measure)).toEqual({
      size: 28,
      lines: ["Monsoon", "reworked khadi"],
    });
    expect(fitTitle("Monsoon reworked in khadi", false, 200, 1, measure).size).toBe(22);
  });

  it("keeps the square's title to one line until the smallest size", () => {
    expect(fitTitle("Monsoon reworked", true, 200, 1, measure)).toEqual({ size: 22, lines: ["Monsoon reworked"] });
    expect(fitTitle("Monsoon", true, 200, 1, measure).size).toBe(34);
  });

  it("cuts a title that never fits, with an ellipsis", () => {
    const { size, lines } = fitTitle("aaaaaaaaaaaaaaaaaa bbbbbbbbbbbbbbbbbb cccccccccccccccccc", false, 200, 1, measure);
    expect(size).toBe(22);
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith("…")).toBe(true);
  });

  it("scales with the output", () => {
    expect(fitTitle("Monsoon", false, 480, 2.4, measure).size).toBeCloseTo(81.6);
  });

  it("has no lines without text", () => {
    expect(fitTitle("   ", false, 200, 1, measure).lines).toEqual([]);
  });
});

describe("overlayLayout", () => {
  it("sets the text bottom left and the credit top right, as the mockup at 2.4x", () => {
    const layout = overlayLayout(
      { title: "Monsoon", subtitle: "Aditi Rao, textile design", credit: true, format: "reel" },
      720,
      1280,
      measure,
    );
    const title = layout.lines.find((line) => line.role === "title");
    const subtitle = layout.lines.find((line) => line.role === "subtitle");
    const credit = layout.lines.find((line) => line.role === "credit");
    expect(title).toMatchObject({ text: "Monsoon", font: "serif", x: 48, align: "left" });
    expect(title?.size).toBeCloseTo(81.6);
    expect(subtitle).toMatchObject({ font: "sans", x: 48 });
    expect(subtitle?.size).toBeCloseTo(28.8);
    expect(credit).toMatchObject({ text: CREDIT_TEXT, align: "right" });
    expect(credit?.x).toBeCloseTo(720 - 28.8);
    expect(credit?.top).toBeCloseTo(28.8);
    // The block ends 28px (67.2 at 2.4x) above the bottom.
    expect(layout.textRect?.y1).toBeCloseTo((1280 - 67.2) / 1280);
    // The title sits above the name.
    expect(title!.top).toBeLessThan(subtitle!.top);
    expect(layout.creditRect).not.toBeNull();
  });

  it("leaves out the credit when it is off, and the text when there is none", () => {
    const layout = overlayLayout({ title: "", subtitle: "", credit: false, format: "square" }, 720, 720, measure);
    expect(layout.lines).toEqual([]);
    expect(layout.textRect).toBeNull();
    expect(layout.creditRect).toBeNull();
  });

  it("keeps the square's text on its own bottom edge", () => {
    const layout = overlayLayout({ title: "Kolam", subtitle: "", credit: true, format: "square" }, 720, 720, measure);
    const title = layout.lines.find((line) => line.role === "title")!;
    expect(title.top + title.size).toBeCloseTo(720 - 67.2);
  });
});

describe("toneFor", () => {
  it("puts light ink on dark photos and dark ink on light ones", () => {
    expect(toneFor(0)).toBe("light");
    expect(toneFor(0.1)).toBe("light");
    expect(toneFor(0.5)).toBe("dark");
    expect(toneFor(1)).toBe("dark");
  });
});

describe("regionStats", () => {
  // A 2 x 2 image: black on the left, white on the right.
  const pixels = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 255]);

  it("reads the box", () => {
    expect(regionStats(pixels, 2, 2, { x0: 0, y0: 0, x1: 0.5, y1: 1 })).toEqual({ median: 0, low: 0, high: 0 });
    expect(regionStats(pixels, 2, 2, { x0: 0.5, y0: 0, x1: 1, y1: 1 }).median).toBeCloseTo(1);
    const both = regionStats(pixels, 2, 2, { x0: 0, y0: 0, x1: 1, y1: 1 });
    expect(both.low).toBe(0);
    expect(both.high).toBeCloseTo(1);
  });

  it("clamps a box that runs off the image", () => {
    expect(regionStats(pixels, 2, 2, { x0: 0.5, y0: -1, x1: 3, y1: 2 }).low).toBeCloseTo(1);
  });

  it("reads mid grey for an empty box", () => {
    expect(regionStats(pixels, 2, 2, { x0: 2, y0: 2, x1: 3, y1: 3 })).toEqual({ median: 0.18, low: 0.18, high: 0.18 });
  });

  it("finds the bright spots a dark average hides", () => {
    // A 10 x 10 black fabric with 20 white sequins: dark on average, bright in places.
    const fabric = new Uint8ClampedArray(10 * 10 * 4);
    for (let i = 0; i < 100; i++) {
      const value = i % 5 === 0 ? 255 : 0;
      fabric.set([value, value, value, 255], i * 4);
    }
    const stats = regionStats(fabric, 10, 10, { x0: 0, y0: 0, x1: 1, y1: 1 });
    expect(stats.median).toBe(0);
    expect(stats.low).toBe(0);
    expect(stats.high).toBeCloseTo(1);
    // Light ink for the black fabric, and a backing for the sequins under the name.
    expect(toneFor(stats.median)).toBe("light");
    expect(backingFor("subtitle", "light", stats)).toBe("plate");
  });
});

describe("contrastRatio", () => {
  it("is 21 for black on white, either way round, and 1 for the same", () => {
    expect(contrastRatio(0, 1)).toBeCloseTo(21);
    expect(contrastRatio(1, 0)).toBeCloseTo(21);
    expect(contrastRatio(0.4, 0.4)).toBe(1);
  });
});

const line = (role: OverlayLine["role"], patch: Partial<OverlayLine> = {}): OverlayLine => ({
  role,
  text: "Aditi Rao, textile design",
  font: "sans",
  size: 28.8,
  x: 48,
  top: 1100,
  width: 300,
  align: "left",
  ...patch,
});

describe("backingFor", () => {
  const calmDark = { median: 0.02, low: 0.01, high: 0.04 };
  const sequins = { median: 0.03, low: 0.01, high: 0.9 };
  const calmLight = { median: 0.8, low: 0.75, high: 0.85 };
  const printOnWhite = { median: 0.7, low: 0.02, high: 0.9 };

  it("draws plain text over calm ground", () => {
    expect(backingFor("title", "light", calmDark)).toBe("none");
    expect(backingFor("subtitle", "light", calmDark)).toBe("none");
    expect(backingFor("credit", "dark", calmLight)).toBe("none");
  });

  it("backs the small lines with a plate and the title with a halo over bright spots", () => {
    expect(toneFor(sequins.median)).toBe("light");
    expect(backingFor("subtitle", "light", sequins)).toBe("plate");
    expect(backingFor("credit", "light", sequins)).toBe("plate");
    expect(backingFor("title", "light", sequins)).toBe("halo");
  });

  it("does the same for dark ink over dark spots", () => {
    expect(toneFor(printOnWhite.median)).toBe("dark");
    expect(backingFor("subtitle", "dark", printOnWhite)).toBe("plate");
    expect(backingFor("title", "dark", printOnWhite)).toBe("halo");
  });

  it("holds the large title to 3:1 and the small lines to 4.5:1", () => {
    expect(MIN_CONTRAST).toEqual({ title: 3, subtitle: 4.5, credit: 4.5 });
  });
});

describe("PLATE", () => {
  /** A plate over a spot, blended as the canvas blends (in sRGB). */
  const over = (plate: (typeof PLATE)["light"], spot: number) =>
    relativeLuminance(
      ...(plate.rgb.map((channel) => channel * plate.alpha + spot * (1 - plate.alpha)) as [number, number, number]),
    );
  const ink = (hex: string) => {
    const value = Number.parseInt(hex.slice(1), 16);
    return relativeLuminance((value >> 16) & 255, (value >> 8) & 255, value & 255);
  };

  it("keeps light ink at 4.5:1 even over a white spot", () => {
    expect(contrastRatio(ink(OVERLAY_INK.light.subtitle), over(PLATE.light, 255))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(ink(OVERLAY_INK.light.title), over(PLATE.light, 255))).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps dark ink at 4.5:1 even over a black spot", () => {
    expect(contrastRatio(ink(OVERLAY_INK.dark.subtitle), over(PLATE.dark, 0))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(ink(OVERLAY_INK.dark.title), over(PLATE.dark, 0))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("line boxes", () => {
  it("places a line in the frame, right-aligned ones from their right edge", () => {
    expect(lineRect(line("subtitle"), 720, 1280)).toEqual({ x0: 48 / 720, y0: 1100 / 1280, x1: 348 / 720, y1: 1128.8 / 1280 });
    const credit = lineRect(line("credit", { x: 691.2, width: 180, align: "right" }), 720, 1280);
    expect(credit.x0).toBeCloseTo(511.2 / 720);
    expect(credit.x1).toBeCloseTo(691.2 / 720);
  });

  it("grows a box on every side", () => {
    const box = padRect({ x0: 0.2, y0: 0.3, x1: 0.4, y1: 0.5 }, 0.05);
    expect(box.x0).toBeCloseTo(0.15);
    expect(box.y0).toBeCloseTo(0.25);
    expect(box.x1).toBeCloseTo(0.45);
    expect(box.y1).toBeCloseTo(0.55);
  });

  it("pads the plate round the line, inside the frame", () => {
    const plate = plateRect(line("subtitle"));
    expect(plate.x).toBeLessThan(48);
    expect(plate.x).toBeGreaterThan(0);
    expect(plate.width).toBeGreaterThan(300);
    expect(plate.y).toBeLessThan(1100);
    expect(plate.y + plate.height).toBeGreaterThan(1128.8);
    const credit = plateRect(line("credit", { x: 691.2, top: 28.8, size: 26.4, width: 180, align: "right" }));
    expect(credit.x + credit.width).toBeLessThan(720);
    expect(credit.y).toBeGreaterThan(0);
  });

  it("measures every line of the layout", () => {
    const layout = overlayLayout(
      { title: "Monsoon", subtitle: "Aditi Rao, textile design", credit: true, format: "reel" },
      720,
      1280,
      measure,
    );
    for (const entry of layout.lines) expect(entry.width).toBeCloseTo(measure(entry.text, entry.size, entry.font));
  });
});

import { describe, expect, it } from "vitest";
import { PALETTE_ATTEMPTS, PALETTE_BATCH, readableSource, readPalettes, type ImageFacts } from "./image-prep";

// The fill-in pass's choices, with the picture reader replaced (decoding needs a browser; it
// was checked in Chromium). Sources are data: URLs, which readableSource accepts anywhere.
// Ids differ per test: pictures that gave nothing are remembered for the session (here, the
// module), as in the browser.

const facts = (hex: string): ImageFacts => ({ width: 800, height: 1000, palette: [{ name: "Indigo", hex }] });

/** n pictures `${prefix}-0`..., read as in `reads`: a hex gives colors, null fails, "blank" gives none. */
function pictures(prefix: string, n: number) {
  return Array.from({ length: n }, (_, i) => ({ itemId: `${prefix}-${i}`, src: `data:image/png;base64,${prefix}${i}` }));
}

function reader(outcome: (src: string) => ImageFacts | null) {
  const seen: string[] = [];
  const read = async (src: string) => {
    seen.push(src);
    return outcome(src);
  };
  return { read, seen };
}

describe("readPalettes", () => {
  it("reads up to PALETTE_BATCH pictures, in order, ready for saveItemPalettes", async () => {
    const { read, seen } = reader(() => facts("#2E3A87"));
    const entries = await readPalettes(pictures("ok", 12), undefined, read);
    expect(entries).toHaveLength(PALETTE_BATCH);
    expect(seen).toHaveLength(PALETTE_BATCH);
    expect(entries[0]).toEqual({ itemId: "ok-0", hexes: ["#2E3A87"], width: 800, height: 1000 });
  });

  it("reads past pictures that give nothing, so they never hold the rest back", async () => {
    // Eight that never give colors (missing, undecodable, blank), then good ones.
    const list = pictures("stuck", 8).concat(pictures("good", 4));
    const { read } = reader((src) => (src.includes("stuck") ? (src.endsWith("1") ? { width: 1, height: 1, palette: [] } : null) : facts("#943128")));
    const entries = await readPalettes(list, undefined, read);
    expect(entries.map((entry) => entry.itemId)).toEqual(["good-0", "good-1", "good-2", "good-3"]);

    // The next visit skips the eight it could not read this session.
    const again = reader(() => facts("#943128"));
    await readPalettes(list, undefined, again.read);
    expect(again.seen.every((src) => src.includes("good"))).toBe(true);
  });

  it("stops after PALETTE_ATTEMPTS tries", async () => {
    const { read, seen } = reader(() => null);
    expect(await readPalettes(pictures("never", PALETTE_ATTEMPTS + 5), undefined, read)).toEqual([]);
    expect(seen).toHaveLength(PALETTE_ATTEMPTS);
  });

  it("skips addresses it may not read and stops when the signal aborts", async () => {
    const outside = [{ itemId: "cdn-0", src: "https://cdn.example.com/a.jpg" }, ...pictures("after", 3)];
    const { read, seen } = reader(() => facts("#2E3A87"));
    expect((await readPalettes(outside, undefined, read)).map((entry) => entry.itemId)).toEqual(["after-0", "after-1", "after-2"]);
    expect(seen.some((src) => src.includes("cdn"))).toBe(false);

    const controller = new AbortController();
    const stopping = reader(() => {
      controller.abort();
      return null;
    });
    // Aborted during the first read: it ends there, and that picture is not marked unreadable.
    expect(await readPalettes(pictures("abort", 3), controller.signal, stopping.read)).toEqual([]);
    expect(stopping.seen).toHaveLength(1);
    const retry = reader(() => facts("#2E3A87"));
    expect((await readPalettes(pictures("abort", 1), undefined, retry.read)).map((entry) => entry.itemId)).toEqual(["abort-0"]);
  });
});

describe("readableSource", () => {
  it("takes object and data URLs; anything else needs a page to compare with", () => {
    expect(readableSource("blob:http://localhost:3000/1")).toBe(true);
    expect(readableSource("data:image/png;base64,AA")).toBe(true);
    // No window here (the server): never readable, so nothing is drawn by mistake.
    expect(readableSource("/api/files/a/b.png")).toBe(false);
  });
});

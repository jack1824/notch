import http from "node:http";
import { Readable } from "node:stream";
import zlib from "node:zlib";
import { describe, expect, it } from "vitest";
import { LINK_PROBLEM_TEXT } from "./saving";
import {
  checkUrl,
  cleanPageUrl,
  decodeEntities,
  INSTAGRAM_FULL_SIZE,
  instagramPost,
  isBlockedAddress,
  LinkError,
  nodeTransport,
  parseLinkInput,
  pinnedLookup,
  pinterestImageCandidates,
  pinterestPinId,
  PREVIEW_DEADLINE_GRACE_MS,
  previewLink,
  readMeta,
  safeGet,
  sniffImage,
  sourceOf,
  tidyTitle,
  type Resolve,
  type Transport,
} from "./link-preview";

// No network: DNS and the transport are replaced (the `resolve` and `transport` seams), and
// the fake transport calls the pinned lookup first, as net.connect does, so the address
// checks run exactly as in production. "server-only" is aliased away in vitest.config.mts.

// ---- fixtures -------------------------------------------------------------------------------

const png = (w: number, h: number) => {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(bytes.buffer).setUint32(16, w);
  new DataView(bytes.buffer).setUint32(20, h);
  return bytes;
};
const jpeg = (w: number, h: number) =>
  // SOI, APP0 (length 16), SOF0 (length 17): height then width.
  new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0,
    0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1,
  ]);
const gif = (w: number, h: number) => new Uint8Array([...Buffer.from("GIF89a"), w & 255, w >> 8, h & 255, h >> 8, 0, 0, 0]);
const webpX = (w: number, h: number) => {
  const b = new Uint8Array(30);
  b.set(Buffer.from("RIFF"), 0);
  b.set(Buffer.from("WEBPVP8X"), 8);
  b[24] = (w - 1) & 255; b[25] = ((w - 1) >> 8) & 255; b[26] = (w - 1) >> 16;
  b[27] = (h - 1) & 255; b[28] = ((h - 1) >> 8) & 255; b[29] = (h - 1) >> 16;
  return b;
};
const avif = (w: number, h: number) => {
  const b = new Uint8Array(64);
  const v = new DataView(b.buffer);
  v.setUint32(0, 24); b.set(Buffer.from("ftypavif"), 4); b.set(Buffer.from("mif1avif"), 16);
  b.set(Buffer.from("ispe"), 36); v.setUint32(44, w); v.setUint32(48, h);
  return b;
};

/** A public resolver: every name answers with a documentation-free public address. */
const publicDns: Resolve = async () => [{ address: "93.184.215.14", family: 4 }];

interface Route {
  status?: number;
  headers?: Record<string, string>;
  body?: Uint8Array | string;
}

/**
 * A fake network. Like net.connect, it calls the pinned lookup first (unless the host is an IP
 * literal), so DNS checks run exactly as in production.
 */
function fakeTransport(routes: Record<string, Route | (() => Route)>, seen: string[] = []): Transport {
  return (url, { lookup, headers }) =>
    new Promise((resolve, reject) => {
      seen.push(url.href);
      const host = url.hostname.replace(/^\[|\]$/g, "");
      const respond = () => {
        const found = routes[url.href];
        const route = typeof found === "function" ? found() : found ?? { status: 404, body: "not found" };
        const body = typeof route.body === "string" ? Buffer.from(route.body) : Buffer.from(route.body ?? new Uint8Array());
        const message = Object.assign(Readable.from(body.length ? [body] : []), {
          statusCode: route.status ?? 200,
          headers: Object.fromEntries(Object.entries(route.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])),
          requestHeaders: headers,
        });
        resolve(message as unknown as http.IncomingMessage);
      };
      if (/^[\d.]+$|:/.test(host)) return respond();
      lookup(host, { all: true }, (error) => (error ? reject(error) : respond()));
    });
}

const html = (head: string) => `<!doctype html><html><head>${head}</head><body></body></html>`;

// ---- addresses --------------------------------------------------------------------------------

describe("isBlockedAddress", () => {
  it.each([
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254",
    "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "198.18.0.1", "192.0.2.1",
    "::1", "::", "fe80::1", "fd12:3456::1", "fc00::1", "ff02::1", "::ffff:127.0.0.1",
    "::ffff:7f00:1", "::ffff:10.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::", "2001:db8::1",
    "fe80::1%en0", "[::1]", "not an ip",
    // IPv4-translated (::ffff:0:a.b.c.d) is not IPv4-mapped: refused whatever it carries.
    "::ffff:0:7f00:1", "::ffff:0:a9fe:a9fe", "::ffff:0:169.254.169.254", "::ffff:0:808:808", "::ffff:00:7f00:1",
  ])("refuses %s", (address) => expect(isBlockedAddress(address)).toBe(true));

  it.each(["93.184.215.14", "151.101.1.1", "8.8.8.8", "2606:4700::6810:84e5", "::ffff:8.8.8.8", "::ffff:808:808", "172.32.0.1", "100.128.0.1"])(
    "allows %s",
    (address) => expect(isBlockedAddress(address)).toBe(false),
  );
});

describe("checkUrl", () => {
  const problem = (href: string) => {
    try {
      checkUrl(new URL(href));
      return null;
    } catch (error) {
      return (error as LinkError).problem;
    }
  };
  it("refuses other schemes, ports, credentials, local names and private literals", () => {
    expect(problem("ftp://example.com/a.jpg")).toBe("invalid_url");
    expect(problem("file:///etc/passwd")).toBe("invalid_url");
    expect(problem("https://example.com:8443/")).toBe("blocked_address");
    expect(problem("http://example.com:443/")).toBe("blocked_address");
    expect(problem("https://user:pw@example.com/")).toBe("blocked_address");
    expect(problem("http://localhost/")).toBe("blocked_address");
    expect(problem("http://printer.local/")).toBe("blocked_address");
    expect(problem("http://0x7f.1/")).toBe("blocked_address"); // WHATWG URL makes it 127.0.0.1
    expect(problem("http://2130706433/")).toBe("blocked_address");
    expect(problem("http://[::ffff:127.0.0.1]/")).toBe("blocked_address");
    expect(problem("http://[::1]/")).toBe("blocked_address");
    expect(problem("http://[::ffff:0:169.254.169.254]/latest/meta-data/")).toBe("blocked_address");
    expect(problem("https://www.pinterest.com:443/pin/1/")).toBe(null);
    expect(problem("http://example.com:80/")).toBe(null);
  });
});

describe("pinnedLookup", () => {
  const run = (resolve: Resolve, all = true) =>
    new Promise<unknown>((done) =>
      pinnedLookup(resolve)("example.com", { all }, (error, address, family) => done(error ?? { address, family })),
    );

  it("refuses a name when any answer is private (mixed records)", async () => {
    const result = await run(async () => [
      { address: "93.184.215.14", family: 4 },
      { address: "127.0.0.1", family: 4 },
    ]);
    expect(result).toBeInstanceOf(LinkError);
    expect((result as LinkError).problem).toBe("blocked_address");
  });

  it("hands net.connect the checked addresses: all of them, or the first", async () => {
    expect(await run(publicDns)).toEqual({ address: [{ address: "93.184.215.14", family: 4 }], family: undefined });
    expect(await run(publicDns, false)).toEqual({ address: "93.184.215.14", family: 4 });
  });

  it("resolves once per connection, so a rebinding answer is never used unchecked", async () => {
    let calls = 0;
    const rebinding: Resolve = async () => (calls++ === 0 ? [{ address: "93.184.215.14", family: 4 }] : [{ address: "127.0.0.1", family: 4 }]);
    await run(rebinding);
    expect(calls).toBe(1);
    expect(((await run(rebinding)) as LinkError).problem).toBe("blocked_address");
  });

  it("connects to the address the lookup returned (the real transport, on a local server)", async () => {
    const server = http.createServer((req, res) => res.end(req.headers.host));
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const { port } = server.address() as { port: number };
    try {
      // A test lookup that maps the made-up name to the local server, bypassing the block.
      const response = await nodeTransport(new URL(`http://pinned.example:${port}/`), {
        headers: {},
        lookup: (_host, _options, callback) => callback(null, [{ address: "127.0.0.1", family: 4 }]),
        signal: AbortSignal.timeout(2000),
      });
      const chunks: Buffer[] = [];
      for await (const chunk of response) chunks.push(chunk as Buffer);
      expect(Buffer.concat(chunks).toString()).toBe(`pinned.example:${port}`);
    } finally {
      server.close();
    }
  });
});

// ---- requests -----------------------------------------------------------------------------------

describe("safeGet", () => {
  const options = (transport: Transport, resolve: Resolve = publicDns) => ({
    accept: "text/html", maxBytes: 1000, signal: AbortSignal.timeout(2000), resolve, transport,
  });

  it("follows redirects by hand and re-checks every hop", async () => {
    const transport = fakeTransport({
      "https://a.example/": { status: 302, headers: { location: "https://b.example/next" } },
      "https://b.example/next": { status: 301, headers: { location: "http://127.0.0.1/admin" } },
    });
    await expect(safeGet(new URL("https://a.example/"), options(transport))).rejects.toMatchObject({ problem: "blocked_address" });
  });

  it("refuses a redirect to a name that resolves privately", async () => {
    const resolve: Resolve = async (host) => [{ address: host === "evil.example" ? "10.0.0.5" : "93.184.215.14", family: 4 }];
    const transport = fakeTransport({ "https://a.example/": { status: 307, headers: { location: "https://evil.example/" } } });
    await expect(safeGet(new URL("https://a.example/"), options(transport, resolve))).rejects.toMatchObject({ problem: "blocked_address" });
  });

  it("stops after five redirects", async () => {
    const routes: Record<string, Route> = {};
    for (let i = 0; i < 7; i++) routes[`https://a.example/${i}`] = { status: 302, headers: { location: `/${i + 1}` } };
    await expect(safeGet(new URL("https://a.example/0"), options(fakeTransport(routes)))).rejects.toMatchObject({ problem: "unreachable" });
  });

  it("allows exactly five (pin.it takes four)", async () => {
    const routes: Record<string, Route> = { "https://a.example/5": { body: "ok" } };
    for (let i = 0; i < 5; i++) routes[`https://a.example/${i}`] = { status: 302, headers: { location: `/${i + 1}` } };
    const response = await safeGet(new URL("https://a.example/0"), options(fakeTransport(routes)));
    expect(new TextDecoder().decode(response.body)).toBe("ok");
  });

  it("caps the decoded size, so a gzip bomb stops at the cap", async () => {
    const bomb = zlib.gzipSync(Buffer.alloc(5_000_000));
    const transport = fakeTransport({ "https://a.example/": { headers: { "content-encoding": "gzip" }, body: bomb } });
    await expect(safeGet(new URL("https://a.example/"), options(transport))).rejects.toMatchObject({ problem: "image_too_large" });
    const kept = await safeGet(new URL("https://a.example/"), { ...options(transport), truncate: true });
    expect(kept.body.length).toBe(1000);
    expect(kept.truncated).toBe(true);
  });

  it("refuses a declared length over the cap before reading", async () => {
    const transport = fakeTransport({ "https://a.example/": { headers: { "content-length": "999999" }, body: "x" } });
    await expect(safeGet(new URL("https://a.example/"), options(transport))).rejects.toMatchObject({ problem: "image_too_large" });
  });

  it("turns an abort into timeout", async () => {
    const never: Transport = (_url, { signal }) =>
      new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    await expect(
      safeGet(new URL("https://a.example/"), { ...options(never), signal: AbortSignal.timeout(20) }),
    ).rejects.toMatchObject({ problem: "timeout" });
  });

  // A page that sends its headers and part of its body, then nothing more.
  const page = Buffer.from(`<html><head><title>Look</title></head><body>${"Ajrakh ".repeat(20000)}</body></html>`);
  const partial: Record<string, Buffer> = {
    identity: page.subarray(0, 200),
    gzip: zlib.gzipSync(page).subarray(0, 200),
    deflate: zlib.deflateSync(page).subarray(0, 200),
    br: zlib.brotliCompressSync(page).subarray(0, 200),
  };
  /** A response that sends `first`, then stalls; or, after `dropAfterMs`, loses its connection. */
  const stalling = (encoding: string, dropAfterMs?: number): Transport => async () => {
    const body = new Readable({ read() {} });
    body.push(partial[encoding]);
    if (dropAfterMs !== undefined) setTimeout(() => body.destroy(new Error("aborted")), dropAfterMs);
    const headers = encoding === "identity" ? {} : { "content-encoding": encoding };
    return Object.assign(body, { statusCode: 200, headers }) as unknown as http.IncomingMessage;
  };

  it.each(Object.keys(partial))("ends a %s body that stalls partway at the time limit", async (encoding) => {
    await expect(
      safeGet(new URL("https://a.example/"), { ...options(stalling(encoding)), maxBytes: 2_000_000, truncate: true, signal: AbortSignal.timeout(100) }),
    ).rejects.toMatchObject({ problem: "timeout" });
  }, 2000);

  it.each(Object.keys(partial))("ends a %s body at once when the connection drops partway", async (encoding) => {
    // The time limit is far off: only the dropped connection can end the read within the test's 1 s.
    await expect(
      safeGet(new URL("https://a.example/"), { ...options(stalling(encoding, 20)), maxBytes: 2_000_000, truncate: true, signal: AbortSignal.timeout(30_000) }),
    ).rejects.toMatchObject({ problem: "unreachable" });
  }, 1000);

  it("ends a stalled gzip page on a real socket at the time limit", async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" });
      res.write(partial.gzip);
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const { port } = server.address() as { port: number };
    // The page's public name, sent to the local server instead (the address checks run first).
    const local: Transport = (_url, transportOptions) =>
      nodeTransport(new URL(`http://127.0.0.1:${port}/`), {
        ...transportOptions,
        lookup: (_host, _options, callback) => callback(null, [{ address: "127.0.0.1", family: 4 }]),
      });
    try {
      const started = Date.now();
      await expect(
        safeGet(new URL("https://slow.example/look"), { ...options(local), maxBytes: 2_000_000, truncate: true, signal: AbortSignal.timeout(300) }),
      ).rejects.toMatchObject({ problem: "timeout" });
      expect(Date.now() - started).toBeLessThan(1500);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  }, 3000);
});

// ---- parsing ------------------------------------------------------------------------------------

describe("readMeta", () => {
  it("reads Pinterest's content-before-property tags", () => {
    const meta = readMeta(
      html(`<meta content="https://i.pinimg.com/736x/b5/73/7f/b5.jpg" data-app="true" name="og:image" property="og:image"/>
            <meta content="Green Checks Ajrakh" data-app="true" name="og:title" property="og:title"/>`),
      "https://www.pinterest.com/pin/1/",
    );
    expect(meta.images).toEqual(["https://i.pinimg.com/736x/b5/73/7f/b5.jpg"]);
    expect(meta.title).toBe("Green Checks Ajrakh");
  });

  it("decodes entities in URLs and titles (Instagram, Wikipedia)", () => {
    const meta = readMeta(
      html(`<meta property="og:image" content="https://cdn.example/a.jpg?x=1&amp;y=2" />
            <meta name="twitter:title" content="Block &amp; Print (&#064;block_and_print) &#x2022; Instagram photo" />`),
      "https://www.instagram.com/p/X/",
    );
    expect(meta.images[0]).toBe("https://cdn.example/a.jpg?x=1&y=2");
    expect(meta.title).toBe("Block & Print (@block_and_print) • Instagram photo");
  });

  it("resolves relative and protocol-relative URLs against <base> or the page", () => {
    const meta = readMeta(
      html(`<base href="/shop/"><meta property="og:image" content="img/a.jpg"><meta name="twitter:image" content="//cdn.example/b.png">`),
      "https://example.com/p/1",
    );
    expect(meta.images).toEqual(["https://example.com/shop/img/a.jpg", "https://cdn.example/b.png"]);
  });

  it("orders candidates and falls back to link rel=image_src", () => {
    const meta = readMeta(
      html(`<link rel="image_src" href="https://e.example/c.jpg"><meta name="twitter:image" content="https://e.example/b.jpg">
            <meta property="og:image" content="https://e.example/a.jpg"><meta property="og:image" content="https://e.example/a.jpg">`),
      "https://e.example/",
    );
    expect(meta.images).toEqual(["https://e.example/a.jpg", "https://e.example/b.jpg", "https://e.example/c.jpg"]);
  });

  it("ignores tags inside scripts and comments, unquoted values, > inside quotes, and javascript: URLs", () => {
    const meta = readMeta(
      html(`<script>var s = '<meta property="og:image" content="https://bad.example/x.jpg">';</script>
            <!-- <meta property="og:image" content="https://bad.example/y.jpg"> -->
            <meta property=og:image content=javascript:alert(1)>
            <meta property='og:title' content='a > b'>
            <META PROPERTY="OG:IMAGE" CONTENT="https://good.example/z.jpg">`),
      "https://e.example/",
    );
    expect(meta.images).toEqual(["https://good.example/z.jpg"]);
    expect(meta.title).toBe("a > b");
  });

  it("falls back to <title>", () => {
    expect(readMeta("<title> Ajrak &ndash; Wikipedia </title>", "https://e.example/").title).toBe("Ajrak – Wikipedia");
  });
});

describe("decodeEntities", () => {
  it("decodes numeric, hex and named references and leaves unknown ones", () => {
    expect(decodeEntities("&#064;a &#x1f95a; &quot;b&quot; &unknown; &#0; &#xD800;")).toBe('@a 🥚 "b" &unknown; &#0; &#xD800;');
  });
});

describe("sniffImage", () => {
  it.each([
    ["jpeg", jpeg(1599, 1200), "image/jpeg", 1599, 1200],
    ["png", png(100, 50), "image/png", 100, 50],
    ["gif", gif(40, 30), "image/gif", 40, 30],
    ["webp", webpX(2720, 1530), "image/webp", 2720, 1530],
    ["avif", avif(1080, 1350), "image/avif", 1080, 1350],
  ] as const)("reads %s", (_name, bytes, mime, width, height) => {
    expect(sniffImage(bytes)).toMatchObject({ mime, width, height });
  });

  it("refuses SVG, HTML, HEIC and junk whatever the header said", () => {
    expect(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(sniffImage(Buffer.from("<!doctype html>"))).toBeNull();
    const heic = avif(1, 1);
    heic.set(Buffer.from("heic"), 8);
    heic.set(Buffer.from("mif1heic"), 16);
    expect(sniffImage(heic)).toBeNull();
    expect(sniffImage(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});

describe("sniffImage, EXIF orientation", () => {
  /** A JPEG whose EXIF says it is stored on its side (orientation 6), little- or big-endian. */
  const turnedJpeg = (w: number, h: number, orientation: number, little: boolean) => {
    const tiff = new Uint8Array(26);
    const view = new DataView(tiff.buffer);
    tiff.set(little ? [0x49, 0x49] : [0x4d, 0x4d], 0);
    view.setUint16(2, 42, little);
    view.setUint32(4, 8, little);
    view.setUint16(8, 1, little); // one entry
    view.setUint16(10, 0x0112, little); // Orientation
    view.setUint16(12, 3, little); // SHORT
    view.setUint32(14, 1, little);
    view.setUint16(18, orientation, little);
    const app1 = new Uint8Array([0xff, 0xe1, 0, 2 + 6 + tiff.length, ...Buffer.from("Exif\0\0"), ...tiff]);
    const frame = jpeg(w, h).subarray(2);
    return new Uint8Array([0xff, 0xd8, ...app1, ...frame]);
  };

  it("gives a phone photo's size as shown", () => {
    expect(sniffImage(turnedJpeg(4032, 3024, 6, true))).toMatchObject({ mime: "image/jpeg", width: 3024, height: 4032 });
    expect(sniffImage(turnedJpeg(4032, 3024, 8, false))).toMatchObject({ width: 3024, height: 4032 });
    expect(sniffImage(turnedJpeg(4032, 3024, 1, true))).toMatchObject({ width: 4032, height: 3024 });
    expect(sniffImage(turnedJpeg(4032, 3024, 3, false))).toMatchObject({ width: 4032, height: 3024 });
  });
});

describe("tidyTitle", () => {
  it.each([
    [
      "Green Checks Ajrakh Hand Block Print Cotton Fabric | Green and white check cotton fabric, Cotton printed fabric in green",
      "Pinterest",
      "pinterest.com",
      "Green Checks Ajrakh Hand Block Print Cotton Fabric",
    ],
    ["Ajrak - Wikipedia", "Wikipedia", "en.wikipedia.org", "Ajrak"],
    ["Ajrak - Wikipedia", null, "en.wikipedia.org", "Ajrak"],
    ["Ajrakh: Rhythm of Blues - Google Arts & Culture", "Google Arts & Culture", "artsandculture.google.com", "Ajrakh: Rhythm of Blues"],
    [
      "The Rainbow, Salisbury Cathedral | Lucas, David | Constable, John (RA) | V&A Explore The Collections",
      "Victoria and Albert Museum: Explore the Collections",
      "collections.vam.ac.uk",
      "The Rainbow, Salisbury Cathedral",
    ],
    ["Dries Van Noten Fall 2025 Ready-to-Wear Collection", "Vogue", "www.vogue.com", "Dries Van Noten Fall 2025 Ready-to-Wear Collection"],
    ["Bagru suit sets #ajrakhprintedsuits #pfbagru", null, "pinterest.com", "Bagru suit sets"],
    ["   ", null, "example.com", null],
  ] as const)("tidies %j", (raw, site, host, expected) => {
    expect(tidyTitle(raw, site, host)).toBe(expected);
  });

  it("cuts a long title on a whole word", () => {
    const title = tidyTitle(`${"Handwoven ".repeat(20)}khadi`, null, "example.com");
    expect(title!.length).toBeLessThanOrEqual(120);
    expect(title).toMatch(/Handwoven$/);
    expect(tidyTitle(null, null, "example.com")).toBeNull();
  });
});

describe("LINK_PROBLEM_TEXT", () => {
  it("says each problem in one plain sentence or two, without em dashes", () => {
    for (const text of Object.values(LINK_PROBLEM_TEXT)) {
      expect(text).toMatch(/^[A-Z].*\.$/);
      expect(text).not.toMatch(/[—–]/);
    }
  });
});

// ---- sites --------------------------------------------------------------------------------------

describe("links", () => {
  it("finds the URL in shared text and strips share tracking", () => {
    expect(parseLinkInput("Check this out https://pin.it/L5_GtHW")?.href).toBe("https://pin.it/L5_GtHW");
    expect(parseLinkInput("www.vogue.com/fashion-shows")?.href).toBe("https://www.vogue.com/fashion-shows");
    expect(parseLinkInput("not a link")).toBeNull();
    expect(parseLinkInput("")).toBeNull();
    // The sentence's punctuation is not the link's; a bracket the address opened is.
    expect(parseLinkInput("Look at this https://example.com/page, so good")?.href).toBe("https://example.com/page");
    expect(parseLinkInput("(https://www.vogue.com/fashion-shows).")?.href).toBe("https://www.vogue.com/fashion-shows");
    expect(parseLinkInput("www.vogue.com/fashion-shows.")?.href).toBe("https://www.vogue.com/fashion-shows");
    expect(parseLinkInput("See https://en.wikipedia.org/wiki/Ajrakh_(textile)!")?.href).toBe("https://en.wikipedia.org/wiki/Ajrakh_(textile)");
    expect(cleanPageUrl(new URL("https://www.instagram.com/p/X/?igsh=abc&utm_source=ig#c"))).toBe("https://www.instagram.com/p/X/");
    expect(cleanPageUrl(new URL("https://shop.example/p?id=3&utm_medium=x"))).toBe("https://shop.example/p?id=3");
  });

  it("reads pin ids and Instagram shortcodes", () => {
    expect(pinterestPinId(new URL("https://in.pinterest.com/pin/mustard-ajrakh--325033298121891414/"))).toBe("325033298121891414");
    expect(pinterestPinId(new URL("https://www.pinterest.com/pin/406238828868956881/sent/?sender=1&invite_code=2"))).toBe("406238828868956881");
    expect(pinterestPinId(new URL("https://www.pinterest.com/nomadicfoodist/"))).toBeNull();
    expect(instagramPost(new URL("https://www.instagram.com/block_and_print/reel/DX7yx0MzkIB/"))).toEqual({ kind: "reel", code: "DX7yx0MzkIB" });
    expect(instagramPost(new URL("https://www.instagram.com/p/DbsBULrBWFx/?igsh=1"))).toEqual({ kind: "p", code: "DbsBULrBWFx" });
    expect(instagramPost(new URL("https://www.instagram.com/block_and_print/"))).toBeNull();
  });

  it("tells Pinterest, Instagram and other sites apart", () => {
    expect(sourceOf(new URL("https://pin.it/x"))).toBe("pinterest");
    expect(sourceOf(new URL("https://in.pinterest.com/pin/1/"))).toBe("pinterest");
    expect(sourceOf(new URL("https://www.instagram.com/p/x/"))).toBe("instagram");
    expect(sourceOf(new URL("https://instagr.am/p/x/"))).toBe("instagram");
    expect(sourceOf(new URL("https://www.vogue.com/"))).toBe("web");
    expect(sourceOf(new URL("https://notpinterest.com/"))).toBe("web");
  });

  it("upgrades a pinimg URL to the original, then 736x", () => {
    expect(pinterestImageCandidates("https://i.pinimg.com/236x/b5/73/7f/b5.jpg")).toEqual([
      "https://i.pinimg.com/originals/b5/73/7f/b5.jpg",
      "https://i.pinimg.com/736x/b5/73/7f/b5.jpg",
      "https://i.pinimg.com/236x/b5/73/7f/b5.jpg",
    ]);
    expect(pinterestImageCandidates("https://example.com/a.jpg")).toEqual(["https://example.com/a.jpg"]);
  });
});

describe("previewLink", () => {
  const oembed = (id: string) =>
    `https://www.pinterest.com/oembed.json?url=${encodeURIComponent(`https://www.pinterest.com/pin/${id}/`)}`;

  it("pin.it: stops at the pin, reads oEmbed, saves the original with the pinner's credit", async () => {
    const seen: string[] = [];
    const transport = fakeTransport(
      {
        "https://pin.it/L5_GtHW": { status: 308, headers: { location: "https://api.pinterest.com/url_shortener/L5_GtHW/redirect/" } },
        "https://api.pinterest.com/url_shortener/L5_GtHW/redirect/": {
          status: 302,
          headers: { location: "http://pinterest.com/pin/406238828868956881/sent/?sender=1&invite_code=2" },
        },
        [oembed("406238828868956881")]: {
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ title: "Vegan white chocolate", author_name: "Lora Nurkova", thumbnail_url: "https://i.pinimg.com/236x/67/11/9a/67.jpg" }),
        },
        "https://i.pinimg.com/originals/67/11/9a/67.jpg": { status: 403, body: "<Error/>" },
        "https://i.pinimg.com/736x/67/11/9a/67.jpg": { headers: { "content-type": "image/jpeg" }, body: jpeg(736, 1104) },
      },
      seen,
    );
    const preview = await previewLink("https://pin.it/L5_GtHW", { resolve: publicDns, transport });
    expect(preview).toMatchObject({
      pageUrl: "https://www.pinterest.com/pin/406238828868956881/",
      source: "pinterest",
      sourceLabel: "Lora Nurkova",
      title: "Vegan white chocolate",
      problem: null,
      image: { mime: "image/jpeg", width: 736, height: 1104 },
    });
    // Never downloaded the 1.4 MB pin page.
    expect(seen.some((href) => href.startsWith("http://pinterest.com/pin/"))).toBe(false);
  });

  it("a Pinterest board is not a pin", async () => {
    const preview = await previewLink("https://www.pinterest.com/nomadicfoodist/?invite_code=1&sender=2", {
      resolve: publicDns,
      transport: fakeTransport({}),
    });
    expect(preview).toMatchObject({ problem: "pinterest_board", image: null, pageUrl: "https://www.pinterest.com/nomadicfoodist/" });
  });

  it("Instagram: credit from og:url, the whole picture from /media/, og:image as the fallback", async () => {
    const page = html(`<meta property="og:image" content="https://scontent.cdninstagram.com/v/crop.jpg?stp=c1&amp;oe=1" />
      <meta property="og:url" content="https://www.instagram.com/block_and_print/p/DbsBULrBWFx/" />`);
    const transport = fakeTransport({
      "https://www.instagram.com/p/DbsBULrBWFx/": { headers: { "content-type": "text/html; charset=utf-8" }, body: page },
      "https://www.instagram.com/p/DbsBULrBWFx/media/?size=l": { status: 302, headers: { location: "https://scontent.cdninstagram.com/v/full.jpg" } },
      "https://scontent.cdninstagram.com/v/full.jpg": { body: jpeg(1080, 1440) },
    });
    const preview = await previewLink("https://www.instagram.com/p/DbsBULrBWFx/?igsh=abc", { resolve: publicDns, transport });
    expect(INSTAGRAM_FULL_SIZE).toBe(true);
    expect(preview).toMatchObject({
      source: "instagram",
      sourceLabel: "@block_and_print",
      pageUrl: "https://www.instagram.com/p/DbsBULrBWFx/",
      title: null,
      image: { width: 1080, height: 1440 },
    });
  });

  it("Instagram's script-only page (private, deleted, or logged out) is instagram_hidden", async () => {
    const transport = fakeTransport({
      "https://www.instagram.com/p/ZZZZZZZZZZZ/": { body: "<html><head><title>Instagram</title></head></html>" },
    });
    expect(await previewLink("https://www.instagram.com/p/ZZZZZZZZZZZ/", { resolve: publicDns, transport })).toMatchObject({
      image: null,
      problem: "instagram_hidden",
    });
  });

  it("a page whose og:image is SVG, then a refused one, saves nothing and says why", async () => {
    const transport = fakeTransport({
      "https://shop.example/p": { body: html(`<meta property="og:image" content="/logo.svg"><meta property="og:title" content="Kota saree">`) },
      "https://shop.example/logo.svg": { headers: { "content-type": "image/svg+xml" }, body: "<svg/>" },
    });
    expect(await previewLink("https://shop.example/p", { resolve: publicDns, transport })).toMatchObject({
      image: null,
      problem: "image_type",
      title: "Kota saree",
    });
    const refused = fakeTransport({ "https://www.etsy.com/listing/1": { status: 403, body: "denied" } });
    expect(await previewLink("https://www.etsy.com/listing/1", { resolve: publicDns, transport: refused })).toMatchObject({ problem: "refused" });
  });

  it("an og:image on a private address is skipped, not fetched", async () => {
    const seen: string[] = [];
    const transport = fakeTransport(
      { "https://blog.example/post": { body: html(`<meta property="og:image" content="http://169.254.169.254/latest/meta-data/">`) } },
      seen,
    );
    expect(await previewLink("https://blog.example/post", { resolve: publicDns, transport })).toMatchObject({ image: null });
    expect(seen).toEqual(["https://blog.example/post"]);
  });

  it("a link straight to a picture saves the picture", async () => {
    const transport = fakeTransport({ "https://upload.example/a.png": { headers: { "content-type": "image/png" }, body: png(952, 1161) } });
    expect(await previewLink("https://upload.example/a.png", { resolve: publicDns, transport })).toMatchObject({
      image: { mime: "image/png", width: 952, height: 1161 },
    });
  });

  it("throws only when there is nothing worth saving", async () => {
    await expect(previewLink("not a link")).rejects.toMatchObject({ problem: "invalid_url" });
    await expect(previewLink("http://10.0.0.1/")).rejects.toMatchObject({ problem: "blocked_address" });
    const privateDns: Resolve = async () => [{ address: "192.168.1.10", family: 4 }];
    await expect(previewLink("https://router.example/", { resolve: privateDns, transport: fakeTransport({}) })).rejects.toMatchObject({
      problem: "blocked_address",
    });
  });

  it("answers by its deadline even when a read ignores the time limit", async () => {
    // A connection that never answers and never hears the abort: only the deadline ends it.
    const deaf: Transport = () => new Promise(() => {});
    const started = Date.now();
    const result = await previewLink("Look https://slow.example/look?utm_source=x", { resolve: publicDns, transport: deaf, timeoutMs: 50 });
    expect(result).toEqual({
      pageUrl: "https://slow.example/look",
      source: "web",
      sourceLabel: null,
      title: null,
      imageAlt: null,
      image: null,
      problem: "timeout",
    });
    expect(Date.now() - started).toBeLessThan(50 + PREVIEW_DEADLINE_GRACE_MS + 500);
  }, 3000);
});

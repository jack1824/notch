import "server-only";

import { promises as dns } from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { pipeline, type Readable } from "node:stream";
import zlib from "node:zlib";
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from "./files";
import { linkInText, trimLink, type LinkProblem } from "./saving";

// The picture behind a pasted or shared link (docs/BUILD_PLAN.md, M5): a Pinterest pin, an
// Instagram post or reel, or any web page with a preview image (og:image, twitter:image,
// link rel=image_src), with the credit to keep beside it (the pinner, "@handle", the site).
// Server only: the store's link saves (src/lib/store/student.ts) call previewLink.
//
// Every request goes through safeGet: http and https on ports 80 and 443 only, DNS answers
// checked against the private and reserved ranges and pinned for the connection (no
// rebinding), redirects followed by hand and checked again at each hop, time limits, and a
// byte cap counted while the body streams (after decompression). Node's own http(s), not
// fetch: fetch cannot pin the address it connects to. No HTML library: the tags are read
// with patterns that allow any attribute order and quoting.
//
// The sentence for each problem lives in src/lib/saving.ts (LINK_PROBLEM_TEXT), which the
// browser can import too.

export type { LinkProblem } from "./saving";

export const MAX_HTML_BYTES = 2 * 1024 * 1024;
export const MAX_JSON_BYTES = 256 * 1024;
export const MAX_REDIRECTS = 5;
/** Per request: connect, headers and body. */
export const REQUEST_TIMEOUT_MS = 6_000;
/**
 * The whole preview: page, oEmbed and up to four image tries. Next runs a tab's server
 * actions one at a time, so a slow preview holds back that tab's other saves; keep it short.
 */
export const PREVIEW_TIMEOUT_MS = 15_000;
/**
 * A hard stop past PREVIEW_TIMEOUT_MS: if a read ever ignores the abort, the preview still
 * answers (problem "timeout") instead of holding one of the store's preview slots for good.
 */
export const PREVIEW_DEADLINE_GRACE_MS = 1_000;
/** Honest, and not "Mozilla/5.0 (compatible; ...)": Shopify refuses that form, and a browser
 *  user agent gets Instagram's script-only page. Tested 2026-10-02. */
export const USER_AGENT = "Notch/0.1 (link preview)";
/**
 * Try instagram.com/p/CODE/media/?size=l (undocumented: the whole picture at 1080 px) before
 * the page's og:image, a 640 px square crop. The most scrape-like step: switch it off here if
 * Instagram objects, and revisit before a hosted launch (docs/BUILD_PLAN.md, M8).
 */
export const INSTAGRAM_FULL_SIZE = true;

export type LinkSource = "pinterest" | "instagram" | "web";

export class LinkError extends Error {
  readonly problem: LinkProblem;
  constructor(problem: LinkProblem, detail?: string) {
    super(detail ?? problem);
    this.name = "LinkError";
    this.problem = problem;
  }
}

export interface FetchedImage {
  bytes: Uint8Array;
  mime: string;
  extension: string;
  width: number | null;
  height: number | null;
  /** Where the bytes came from (logs and tests; not stored). */
  url: string;
}

export interface LinkPreview {
  /** items.url: the page, canonical, without share-tracking parameters. */
  pageUrl: string;
  source: LinkSource;
  /** items.source_label: the pinner, "@username", or the site's name. */
  sourceLabel: string | null;
  /** items.title */
  title: string | null;
  /** og:image:alt when the page gives one (a start for alt_text, never published unedited). */
  imageAlt: string | null;
  image: FetchedImage | null;
  /** Why image is null. */
  problem: LinkProblem | null;
}

// =============================================================================================
// Addresses
// =============================================================================================

const BLOCKED = new net.BlockList();
for (const [prefix, bits] of [
  ["0.0.0.0", 8], // "this network"
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, cloud metadata (169.254.169.254)
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // TEST-NET-1
  ["192.88.99.0", 24], // 6to4 relay anycast
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // TEST-NET-2
  ["203.0.113.0", 24], // TEST-NET-3
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved, broadcast
] as const) {
  BLOCKED.addSubnet(prefix, bits, "ipv4");
}
for (const [prefix, bits] of [
  ["::", 96], // unspecified, loopback (::1), IPv4-compatible (deprecated)
  ["64:ff9b::", 96], // NAT64: reaches IPv4 through a gateway
  ["64:ff9b:1::", 48], // local-use NAT64
  ["100::", 64], // discard
  ["2001::", 23], // IETF protocol assignments, Teredo
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4: embeds an IPv4 address
  ["fc00::", 7], // unique local
  ["fe80::", 10], // link-local
  ["fec0::", 10], // site-local (deprecated)
  ["ff00::", 8], // multicast
] as const) {
  BLOCKED.addSubnet(prefix, bits, "ipv6");
}
// Unrouted and translated forms of IPv4 that are not checked as IPv4 below: refused outright.
BLOCKED.addSubnet("::ffff:0:0:0", 96, "ipv6"); // IPv4-translated (SIIT), ::ffff:0:a.b.c.d
const GLOBAL_UNICAST_V6 = new net.BlockList();
GLOBAL_UNICAST_V6.addSubnet("2000::", 3, "ipv6");
/**
 * IPv4-mapped IPv6 and nothing else: "::ffff:" and then exactly one IPv4 address (dotted, or
 * as two hex groups). ::ffff:0:a.b.c.d (IPv4-translated) has three groups, so it is not
 * mapped: it falls through to the global unicast check, which refuses it.
 */
const IPV4_MAPPED = /^::ffff:(?:\d{1,3}(?:\.\d{1,3}){3}|[0-9a-f]{1,4}:[0-9a-f]{1,4})$/i;

/**
 * True for any address a server must not fetch from: private, loopback, link-local, CGNAT,
 * multicast, reserved and documentation ranges, and IPv6 outside global unicast. IPv4-mapped
 * IPv6 (::ffff:127.0.0.1, ::ffff:7f00:1) is checked as the IPv4 address it carries; every
 * other IPv6 form that carries an IPv4 address (IPv4-translated ::ffff:0:a.b.c.d, NAT64,
 * 6to4, IPv4-compatible) is refused.
 */
export function isBlockedAddress(address: string): boolean {
  const bare = address.replace(/^\[|\]$/g, "").replace(/%.*$/, ""); // brackets, zone id
  const family = net.isIP(bare);
  if (family === 4) return BLOCKED.check(bare, "ipv4");
  if (family !== 6) return true;
  // BlockList checks a mapped address against the IPv4 rules (verified on Node 22.23).
  if (IPV4_MAPPED.test(bare)) return BLOCKED.check(bare, "ipv6");
  return BLOCKED.check(bare, "ipv6") || !GLOBAL_UNICAST_V6.check(bare, "ipv6");
}

const BLOCKED_NAME = /(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain|home\.arpa)\.?$/i;

/** Throws LinkError("blocked_address" | "invalid_url") for an address the server must not open. */
export function checkUrl(url: URL): void {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new LinkError("invalid_url", url.protocol);
  if (url.username || url.password) throw new LinkError("blocked_address", "credentials");
  const defaultPort = url.protocol === "https:" ? "443" : "80";
  if (url.port !== "" && url.port !== defaultPort) throw new LinkError("blocked_address", `port ${url.port}`);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!host) throw new LinkError("invalid_url", "no host");
  // WHATWG URL has already turned 0x7f.1, 2130706433 and 127.1 into 127.0.0.1.
  if (net.isIP(host)) {
    if (isBlockedAddress(host)) throw new LinkError("blocked_address", host);
    return;
  }
  if (!host.includes(".") || BLOCKED_NAME.test(host)) throw new LinkError("blocked_address", host);
}

export type Resolve = (hostname: string) => Promise<{ address: string; family: number }[]>;

export const systemResolve: Resolve = (hostname) => dns.lookup(hostname, { all: true, verbatim: true });

type LookupFunction = NonNullable<http.RequestOptions["lookup"]>;

/**
 * The `lookup` for http(s).request: resolves the name, refuses the connection when any answer
 * is a blocked address, and hands net.connect exactly the addresses it checked, so the socket
 * connects to a checked address (DNS rebinding cannot swap it between check and connect).
 * net.connect calls it with { all: true } because autoSelectFamily is on by default in Node 22.
 */
export function pinnedLookup(resolve: Resolve): LookupFunction {
  return (hostname, options, callback) => {
    resolve(hostname).then(
      (answers) => {
        if (answers.length === 0) {
          return callback(new LinkError("unreachable", `no address for ${hostname}`), "", 0);
        }
        if (answers.some((answer) => isBlockedAddress(answer.address))) {
          return callback(new LinkError("blocked_address", hostname), "", 0);
        }
        const wanted = options.family === 4 || options.family === 6 ? options.family : 0;
        const usable = wanted ? answers.filter((answer) => answer.family === wanted) : answers;
        if (usable.length === 0) return callback(new LinkError("unreachable", "no address in family"), "", 0);
        if (options.all) callback(null, usable);
        else callback(null, usable[0].address, usable[0].family);
      },
      (error: NodeJS.ErrnoException) => callback(error, "", 0),
    );
  };
}

// =============================================================================================
// Requests
// =============================================================================================

export interface SafeResponse {
  url: URL;
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Uint8Array;
  /** The body stopped at maxBytes (only when truncate is set). */
  truncated: boolean;
}

export interface SafeGetOptions {
  accept: string;
  maxBytes: number;
  /** Keep the first maxBytes instead of failing (HTML: the tags may sit early). */
  truncate?: boolean;
  signal: AbortSignal;
  resolve: Resolve;
  maxRedirects?: number;
  /** Stop at the first redirect target this accepts, without fetching it (pin.it to /pin/ID). */
  stopAt?: (url: URL) => boolean;
  transport?: Transport;
}

/** One request with the transport's own seam, so tests can replace the network. */
export type Transport = (url: URL, options: TransportOptions) => Promise<http.IncomingMessage>;
export interface TransportOptions {
  headers: Record<string, string>;
  lookup: LookupFunction;
  signal: AbortSignal;
}

export const nodeTransport: Transport = (url, { headers, lookup, signal }) =>
  new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const request = client.request(
      url,
      {
        method: "GET",
        headers,
        lookup,
        signal,
        // A fresh socket per request: no pooled connection to another host's address.
        agent: false,
        maxHeaderSize: 32 * 1024,
      },
      resolve,
    );
    request.on("error", reject);
    request.end();
  });

function asLinkError(error: unknown, signal: AbortSignal): LinkError {
  if (error instanceof LinkError) return error;
  if (signal.aborted || (error as { name?: string })?.name === "AbortError") return new LinkError("timeout");
  // ENOTFOUND, ECONNREFUSED, ECONNRESET, certificate errors, HPE_* parse errors.
  return new LinkError("unreachable", (error as Error)?.message);
}

export async function safeGet(start: URL, options: SafeGetOptions): Promise<SafeResponse> {
  const lookup = pinnedLookup(options.resolve);
  let url = start;
  for (let hop = 0; ; hop++) {
    checkUrl(url);
    const signal = AbortSignal.any([options.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]);
    let response: http.IncomingMessage;
    try {
      response = await (options.transport ?? nodeTransport)(url, {
        headers: {
          "user-agent": USER_AGENT,
          accept: options.accept,
          "accept-language": "en-US,en;q=0.9",
          "accept-encoding": options.accept.startsWith("image/") ? "identity" : "gzip, deflate, br",
        },
        lookup,
        signal,
      });
    } catch (error) {
      throw asLinkError(error, signal);
    }
    const status = response.statusCode ?? 0;
    const location = response.headers.location;
    if (status >= 300 && status < 400 && location) {
      response.resume();
      if (hop >= (options.maxRedirects ?? MAX_REDIRECTS)) throw new LinkError("unreachable", "too many redirects");
      let next: URL;
      try {
        next = new URL(location, url);
      } catch {
        throw new LinkError("unreachable", "bad redirect");
      }
      next.hash = "";
      if (options.stopAt?.(next)) {
        return { url: next, status, headers: response.headers, body: new Uint8Array(0), truncated: false };
      }
      url = next;
      continue;
    }
    try {
      const { bytes, truncated } = await readBody(response, options.maxBytes, options.truncate ?? false, signal);
      return { url, status, headers: response.headers, body: bytes, truncated };
    } catch (error) {
      throw asLinkError(error, signal);
    }
  }
}

function decoder(encoding: string | undefined): zlib.Gunzip | zlib.Inflate | zlib.BrotliDecompress | null {
  switch ((encoding ?? "").trim().toLowerCase()) {
    case "gzip":
    case "x-gzip":
      return zlib.createGunzip();
    case "deflate":
      return zlib.createInflate();
    case "br":
      return zlib.createBrotliDecompress();
    default:
      return null;
  }
}

/**
 * The body as it reads, decompressed. pipeline, never pipe: when the request's timeout
 * destroys the response partway through a compressed body, pipe leaves the decompressor
 * waiting for an end that never comes; pipeline destroys it too, so the read ends.
 */
function decoded(response: http.IncomingMessage): Readable {
  const unzip = decoder(response.headers["content-encoding"]);
  // The callback only stops pipeline from throwing: the read sees the same error on `unzip`.
  return unzip ? pipeline(response, unzip, () => {}) : response;
}

/**
 * Reads a body, counting decoded bytes, so a small compressed body cannot expand past the cap.
 * Ends with LinkError("timeout") when `signal` aborts, whatever the stream is doing.
 */
async function readBody(
  response: http.IncomingMessage,
  maxBytes: number,
  truncate: boolean,
  signal: AbortSignal,
): Promise<{ bytes: Uint8Array; truncated: boolean }> {
  const declared = Number(response.headers["content-length"]);
  const encoded = Boolean(response.headers["content-encoding"]);
  if (!truncate && !encoded && Number.isFinite(declared) && declared > maxBytes) {
    response.destroy();
    throw new LinkError("image_too_large");
  }
  const chunks: Buffer[] = [];
  let total = 0;
  const stream = decoded(response);
  const stop = () => stream.destroy(new LinkError("timeout"));
  if (signal.aborted) stop();
  else signal.addEventListener("abort", stop, { once: true });
  try {
    for await (const chunk of stream as AsyncIterable<Buffer>) {
      if (total + chunk.length > maxBytes) {
        if (!truncate) throw new LinkError("image_too_large");
        chunks.push(chunk.subarray(0, maxBytes - total));
        total = maxBytes;
        return { bytes: new Uint8Array(Buffer.concat(chunks, total)), truncated: true };
      }
      chunks.push(chunk);
      total += chunk.length;
    }
  } finally {
    signal.removeEventListener("abort", stop);
    response.destroy();
    stream.destroy();
  }
  return { bytes: new Uint8Array(Buffer.concat(chunks, total)), truncated: false };
}

// =============================================================================================
// Reading a page's tags (no HTML library)
// =============================================================================================

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…", bull: "•", middot: "·",
  copy: "©", reg: "®", trade: "™", laquo: "«", raquo: "»", times: "×",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#\d{1,7}|#x[0-9a-f]{1,6}|[a-z][a-z0-9]{1,31});?/gi, (match, ref: string) => {
    if (ref[0] === "#") {
      const code = ref[1] === "x" || ref[1] === "X" ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : match;
    }
    return NAMED[ref.toLowerCase()] ?? match;
  });
}

/** A tag's attributes, names lower-cased, values decoded. Handles any order and quoting. */
export function attributesOf(source: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  const pattern = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  for (const match of source.matchAll(pattern)) {
    const name = match[1].toLowerCase();
    if (name in attributes) continue; // the first wins, as in a browser
    attributes[name] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return attributes;
}

export interface PageMeta {
  /** Image candidates, best first, absolute http(s) URLs, no duplicates. */
  images: string[];
  imageAlt: string | null;
  title: string | null;
  siteName: string | null;
  canonical: string | null;
  /** og:url as given (Instagram's carries the username; its canonical does not). */
  url: string | null;
  type: string | null;
}

const IMAGE_KEYS = ["og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"];

/** The preview tags of a page: og:*, twitter:*, link rel=image_src and canonical, <title>. */
export function readMeta(html: string, pageUrl: string): PageMeta {
  // Scripts, styles and comments can hold text that looks like tags.
  const text = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");

  const meta = new Map<string, string[]>();
  const links: { rel: string[]; href: string }[] = [];
  let base: string | null = null;
  const tag = /<(meta|link|base)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  for (const match of text.matchAll(tag)) {
    const attributes = attributesOf(match[2]);
    const kind = match[1].toLowerCase();
    if (kind === "meta") {
      const key = (attributes.property ?? attributes.name ?? attributes.itemprop ?? "").trim().toLowerCase();
      const content = attributes.content?.trim();
      if (!key || !content) continue;
      meta.set(key, [...(meta.get(key) ?? []), content]);
    } else if (kind === "link" && attributes.href) {
      links.push({ rel: (attributes.rel ?? "").toLowerCase().split(/\s+/), href: attributes.href.trim() });
    } else if (kind === "base" && attributes.href && base === null) {
      base = attributes.href.trim();
    }
  }

  let baseUrl = pageUrl;
  try {
    if (base) baseUrl = new URL(base, pageUrl).href;
  } catch {
    /* keep the page */
  }
  const absolute = (value: string): string | null => {
    try {
      const url = new URL(value, baseUrl);
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
    } catch {
      return null;
    }
  };

  const raw = [
    ...IMAGE_KEYS.flatMap((key) => meta.get(key) ?? []),
    ...links.filter((link) => link.rel.includes("image_src")).map((link) => link.href),
    ...(meta.get("image") ?? []), // itemprop="image"
  ];
  const images = [...new Set(raw.map(absolute).filter((url): url is string => url !== null))];

  const first = (...keys: string[]) => {
    for (const key of keys) {
      const value = meta.get(key)?.[0];
      if (value) return clean(value);
    }
    return null;
  };
  const titleTag = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(text)?.[1];
  const canonical = links.find((link) => link.rel.includes("canonical"))?.href ?? meta.get("og:url")?.[0] ?? null;

  return {
    images,
    imageAlt: first("og:image:alt", "twitter:image:alt"),
    title: first("og:title", "twitter:title") ?? (titleTag ? clean(decodeEntities(titleTag)) : null),
    siteName: first("og:site_name"),
    canonical: canonical ? absolute(canonical) : null,
    url: meta.get("og:url")?.[0] ? absolute(meta.get("og:url")![0]) : null,
    type: first("og:type"),
  };
}

function clean(text: string, max = 200): string | null {
  const value = text.replace(/\s+/g, " ").trim();
  return value ? value.slice(0, max) : null;
}

/** The text of an HTML body in its declared charset (header, then <meta charset>), else UTF-8. */
export function htmlText(bytes: Uint8Array, contentType: string | undefined): string {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 4096));
  const charset =
    /charset\s*=\s*["']?([\w-]+)/i.exec(contentType ?? "")?.[1] ??
    /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1] ??
    "utf-8";
  try {
    return new TextDecoder(charset.toLowerCase()).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

// =============================================================================================
// Image bytes: the type from the magic bytes, and the pixel size
// =============================================================================================

export interface SniffedImage {
  mime: string;
  extension: string;
  width: number | null;
  height: number | null;
}

const ascii = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, start + length));

/** The EXIF orientation (1–8) in a TIFF block starting at `start`, or null when there is none. */
function exifOrientation(view: DataView, start: number, end: number): number | null {
  if (start + 8 > end) return null;
  const order = view.getUint16(start);
  if (order !== 0x4949 && order !== 0x4d4d) return null;
  const little = order === 0x4949;
  const ifd = start + view.getUint32(start + 4, little);
  if (ifd + 2 > end) return null;
  const count = view.getUint16(ifd, little);
  for (let entry = 0; entry < count; entry++) {
    const at = ifd + 2 + entry * 12;
    if (at + 12 > end) return null;
    if (view.getUint16(at, little) === 0x0112) return view.getUint16(at + 8, little);
  }
  return null;
}

/**
 * The image's real type (JPEG, PNG, WebP, GIF, AVIF) from its first bytes, with its size as
 * shown (a JPEG's EXIF rotation applied); null for anything else, whatever it claims to be.
 */
export function sniffImage(bytes: Uint8Array): SniffedImage | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const size = (mime: string, width: number | null, height: number | null): SniffedImage => ({
    mime,
    extension: IMAGE_TYPES[mime],
    width: width && width > 0 ? width : null,
    height: height && height > 0 ? height : null,
  });
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    // Walk the segments to the first start-of-frame (C0–CF but C4, C8, CC). A phone photo
    // stored on its side says so in its EXIF orientation (5–8): its shown size is swapped.
    let turned = false;
    let at = 2;
    while (at + 9 < bytes.length) {
      if (bytes[at] !== 0xff) {
        at++;
        continue;
      }
      const marker = bytes[at + 1];
      if (marker === 0xff) {
        at++;
        continue;
      }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        at += 2;
        continue;
      }
      const length = view.getUint16(at + 2);
      if (marker === 0xe1 && ascii(bytes, at + 4, 6) === "Exif\0\0") {
        const orientation = exifOrientation(view, at + 10, Math.min(bytes.length, at + 2 + length));
        turned = orientation !== null && orientation >= 5 && orientation <= 8;
      }
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        const height = view.getUint16(at + 5);
        const width = view.getUint16(at + 7);
        return turned ? size("image/jpeg", height, width) : size("image/jpeg", width, height);
      }
      at += 2 + length;
    }
    return size("image/jpeg", null, null);
  }
  if (bytes.length >= 24 && ascii(bytes, 0, 8) === "\x89PNG\r\n\x1a\n") {
    return size("image/png", view.getUint32(16), view.getUint32(20));
  }
  if (bytes.length >= 10 && (ascii(bytes, 0, 6) === "GIF87a" || ascii(bytes, 0, 6) === "GIF89a")) {
    return size("image/gif", view.getUint16(6, true), view.getUint16(8, true));
  }
  if (bytes.length >= 30 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    const chunk = ascii(bytes, 12, 4);
    if (chunk === "VP8 ") {
      return size("image/webp", view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff);
    }
    if (chunk === "VP8L") {
      const b = view.getUint32(21, true);
      return size("image/webp", (b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1);
    }
    if (chunk === "VP8X") {
      const w = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      const h = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      return size("image/webp", w, h);
    }
    return size("image/webp", null, null);
  }
  if (bytes.length >= 16 && ascii(bytes, 4, 4) === "ftyp") {
    const boxSize = view.getUint32(0);
    const brands = [ascii(bytes, 8, 4)];
    for (let at = 16; at + 4 <= Math.min(boxSize, bytes.length); at += 4) brands.push(ascii(bytes, at, 4));
    if (brands.includes("avif") || brands.includes("avis")) {
      // The first 'ispe' box holds the size (good enough for a card's proportions).
      const limit = Math.min(bytes.length - 12, 64 * 1024);
      for (let at = 0; at < limit; at++) {
        if (bytes[at] === 0x69 && ascii(bytes, at, 4) === "ispe") {
          return size("image/avif", view.getUint32(at + 8), view.getUint32(at + 12));
        }
      }
      return size("image/avif", null, null);
    }
  }
  return null;
}

// =============================================================================================
// Sites
// =============================================================================================

const PINTEREST_HOST = /(^|\.)pinterest\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/i;
const PIN_IT_HOST = /^pin\.it$/i;
const INSTAGRAM_HOST = /(^|\.)instagram\.com$|^instagr\.am$/i;

export function sourceOf(url: URL): LinkSource {
  if (PINTEREST_HOST.test(url.hostname) || PIN_IT_HOST.test(url.hostname)) return "pinterest";
  if (INSTAGRAM_HOST.test(url.hostname)) return "instagram";
  return "web";
}

/** The pin's id in /pin/123/ or /pin/some-title--123/; null for boards, profiles and pin.it. */
export function pinterestPinId(url: URL): string | null {
  if (!PINTEREST_HOST.test(url.hostname)) return null;
  return /^\/pin\/(?:[^/]*--)?(\d{6,25})\/?/.exec(url.pathname)?.[1] ?? null;
}

/** i.pinimg.com/{size}/aa/bb/cc/hash.jpg: the original first, then 736x, then as given. */
export function pinterestImageCandidates(imageUrl: string): string[] {
  const match = /^https:\/\/i\.pinimg\.com\/(?:originals|\d+x(?:\d+)?(?:_[A-Z]+)?)\/(.+)$/.exec(imageUrl);
  if (!match) return [imageUrl];
  return [...new Set([`https://i.pinimg.com/originals/${match[1]}`, `https://i.pinimg.com/736x/${match[1]}`, imageUrl])];
}

/** /p/CODE/, /reel/CODE/, /reels/CODE/, /tv/CODE/, also under /{username}/. */
export function instagramPost(url: URL): { kind: "p" | "reel" | "tv"; code: string } | null {
  if (!INSTAGRAM_HOST.test(url.hostname)) return null;
  const match = /^\/(?:[\w.]+\/)?(p|reels?|tv)\/([A-Za-z0-9_-]{5,40})\/?/.exec(url.pathname);
  if (!match) return null;
  return { kind: match[1] === "p" ? "p" : match[1] === "tv" ? "tv" : "reel", code: match[2] };
}

/** "@username" from og:url (https://www.instagram.com/{username}/p/CODE/) or the title. */
export function instagramCredit(meta: PageMeta, rawTitle: string | null): string | null {
  const fromUrl = meta.url ? /instagram\.com\/([\w.]{1,30})\/(?:p|reels?|tv)\//.exec(meta.url)?.[1] : null;
  const fromTitle = rawTitle ? /\(@([\w.]{1,30})\)/.exec(rawTitle)?.[1] : null;
  const name = fromUrl ?? fromTitle;
  return name ? `@${name}` : null;
}

const TRACKING = /^(utm_\w+|igsh|igshid|fbclid|gclid|dclid|msclkid|mc_eid|mc_cid|si|mibextid|invite_code|sender|ref_src|_branch_match_id)$/i;

/** The page address to keep: no fragment, no share-tracking parameters (igsh, utm_*, invite_code...). */
export function cleanPageUrl(url: URL): string {
  const copy = new URL(url.href);
  copy.hash = "";
  for (const key of [...copy.searchParams.keys()]) if (TRACKING.test(key)) copy.searchParams.delete(key);
  return copy.href;
}

/** A saved reference's title from a page title: the part before " | ", without the site's name
 *  or hashtags, at most 120 characters ending on a whole word. */
export function tidyTitle(raw: string | null, siteName: string | null, host: string): string | null {
  if (!raw) return null;
  let text = raw.replace(/\s+/g, " ").trim();
  const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (siteName) text = text.replace(new RegExp(`\\s+[-–—|·•:]\\s+${escape(siteName)}\\s*$`, "i"), "");
  // "Ajrak - Wikipedia" on en.wikipedia.org: a last part the host contains is the site's name.
  const last = /\s+[-–—|·•]\s+([^-–—|·•]{2,40})$/.exec(text);
  if (last && host.toLowerCase().includes(last[1].toLowerCase().replace(/[^a-z0-9]/g, ""))) text = text.slice(0, last.index);
  text = text.split(/\s+\|\s+/)[0];
  text = text.replace(/(^|\s)#[\p{L}\p{N}_]+/gu, "").replace(/\s+/g, " ").trim();
  if (text.length > 120) {
    const cut = text.slice(0, 121);
    text = cut.slice(0, Math.max(cut.lastIndexOf(" "), 60)).replace(/[\s,.;:–—-]+$/, "");
  }
  return text || null;
}

/**
 * First http(s) URL in shared text ("Look at this https://pin.it/abc"), or the text as a URL,
 * without the sentence's punctuation around it (linkInText, the share page's rule too).
 */
export function parseLinkInput(text: string): URL | null {
  const trimmed = text.trim();
  const found = linkInText(trimmed) ?? trimLink(trimmed);
  if (!found) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(found) ? found : `https://${found}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    url.hash = "";
    return url;
  } catch {
    return null;
  }
}

// =============================================================================================
// The preview
// =============================================================================================

export interface PreviewOptions {
  signal?: AbortSignal;
  /** Test seams: DNS, the network and the time limit (PREVIEW_TIMEOUT_MS). */
  resolve?: Resolve;
  transport?: Transport;
  timeoutMs?: number;
}

interface Ctx {
  signal: AbortSignal;
  resolve: Resolve;
  transport: Transport;
}

const HTML_ACCEPT = "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8";
// JPEG first: CDNs (Vogue, Shopify) ignore q-values and send WebP whenever "webp" is listed;
// @react-pdf/renderer (M7 PDF export) reads only JPEG and PNG. WebP/AVIF still pass the sniffer.
const IMAGE_ACCEPT = "image/jpeg,image/png,image/gif;q=0.9,image/*;q=0.5";

function problemForStatus(status: number): LinkProblem | null {
  if (status >= 200 && status < 300) return null;
  if (status === 404 || status === 410) return "not_found";
  if (status === 401 || status === 403 || status === 429 || status === 451 || status === 999) return "refused";
  return "unreachable";
}

/** Downloads the first candidate that is a JPEG, PNG, WebP, GIF or AVIF within 15 MB. */
async function fetchImage(
  candidates: string[],
  ctx: Ctx,
): Promise<{ image: FetchedImage | null; problem: LinkProblem | null }> {
  let problem: LinkProblem = "no_image";
  for (const candidate of candidates.slice(0, 4)) {
    let url: URL;
    try {
      url = new URL(candidate);
    } catch {
      continue;
    }
    // An http:// og:image (Shopify) is tried over https first.
    const tries = url.protocol === "http:" ? [new URL(url.href.replace(/^http:/, "https:")), url] : [url];
    for (const attempt of tries) {
      try {
        const response = await safeGet(attempt, { accept: IMAGE_ACCEPT, maxBytes: MAX_IMAGE_BYTES, ...ctx });
        const statusProblem = problemForStatus(response.status);
        if (statusProblem) {
          problem = statusProblem === "not_found" ? "no_image" : statusProblem;
          continue;
        }
        const sniffed = sniffImage(response.body);
        if (!sniffed) {
          problem = "image_type";
          continue;
        }
        return { image: { bytes: response.body, ...sniffed, url: response.url.href }, problem: null };
      } catch (error) {
        if (!(error instanceof LinkError)) throw error;
        if (error.problem === "timeout") return { image: null, problem: "timeout" };
        problem = error.problem === "blocked_address" ? "no_image" : error.problem;
      }
    }
  }
  return { image: null, problem };
}

function fetchPage(url: URL, ctx: Ctx): Promise<SafeResponse> {
  return safeGet(url, { accept: HTML_ACCEPT, maxBytes: MAX_HTML_BYTES, truncate: true, ...ctx });
}

async function fetchJson(url: URL, ctx: Ctx): Promise<Record<string, unknown> | null> {
  try {
    const response = await safeGet(url, { accept: "application/json", maxBytes: MAX_JSON_BYTES, ...ctx });
    if (response.status !== 200) return null;
    const value = JSON.parse(new TextDecoder().decode(response.body));
    return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  } catch (error) {
    if (error instanceof LinkError && error.problem === "timeout") throw error;
    return null;
  }
}

const text = (value: unknown, max = 200): string | null => (typeof value === "string" ? clean(value, max) : null);

async function previewPinterest(start: URL, ctx: Ctx): Promise<LinkPreview> {
  let url = start;
  if (PIN_IT_HOST.test(url.hostname)) {
    // pin.it -> api.pinterest.com/url_shortener/.../redirect/ -> http://pinterest.com/pin/ID/sent/?...
    // -> https://pinterest.com/... -> https://www.pinterest.com/... (4 hops). Stop at the pin.
    const hop = await safeGet(url, {
      accept: HTML_ACCEPT,
      maxBytes: MAX_HTML_BYTES,
      truncate: true,
      ...ctx,
      stopAt: (next) => pinterestPinId(next) !== null,
    });
    url = hop.url;
  }
  const pinId = pinterestPinId(url);
  if (!pinId) {
    return {
      pageUrl: cleanPageUrl(url),
      source: "pinterest",
      sourceLabel: null,
      title: null,
      imageAlt: null,
      image: null,
      problem: "pinterest_board",
    };
  }
  const pageUrl = `https://www.pinterest.com/pin/${pinId}/`;
  // oEmbed: about 1 KB, where the pin page is 1.1 to 1.5 MB with og:image near its end.
  const oembed = await fetchJson(
    new URL(`https://www.pinterest.com/oembed.json?url=${encodeURIComponent(pageUrl)}`),
    ctx,
  );
  let title = tidyTitle(text(oembed?.title, 400), "Pinterest", "pinterest.com");
  const sourceLabel = text(oembed?.author_name, 120);
  let candidates = typeof oembed?.thumbnail_url === "string" ? pinterestImageCandidates(oembed.thumbnail_url) : [];
  let imageAlt: string | null = null;
  if (candidates.length === 0) {
    const page = await fetchPage(new URL(pageUrl), ctx);
    const meta = readMeta(htmlText(page.body, page.headers["content-type"]), page.url.href);
    title ??= tidyTitle(meta.title, "Pinterest", "pinterest.com");
    imageAlt = meta.imageAlt;
    candidates = meta.images.flatMap(pinterestImageCandidates);
  }
  const { image, problem } = await fetchImage(candidates, ctx);
  return { pageUrl, source: "pinterest", sourceLabel, title, imageAlt, image, problem };
}

async function previewInstagram(url: URL, ctx: Ctx): Promise<LinkPreview> {
  const post = instagramPost(url);
  if (!post) return previewWeb(url, ctx, "instagram");
  const pageUrl = `https://www.instagram.com/${post.kind}/${post.code}/`;
  // The page (with a non-browser user agent) carries og:image, a 640 px square crop, and the
  // credit; /p/CODE/media/?size=l redirects to the whole picture at 1080 px (undocumented).
  const page = await fetchPage(new URL(pageUrl), ctx);
  const meta = readMeta(htmlText(page.body, page.headers["content-type"]), page.url.href);
  const rawTitle = meta.title;
  const sourceLabel = instagramCredit(meta, rawTitle);
  const fullSize = INSTAGRAM_FULL_SIZE ? [`https://www.instagram.com/p/${post.code}/media/?size=l`] : [];
  const candidates = [...fullSize, ...meta.images];
  const { image, problem } = await fetchImage(candidates, ctx);
  const hidden = meta.images.length === 0 && !image;
  return {
    pageUrl,
    source: "instagram",
    sourceLabel,
    // "Name (@user) • Instagram photo" says nothing the credit does not: no title.
    title: null,
    imageAlt: meta.imageAlt,
    image,
    problem: hidden ? "instagram_hidden" : problem,
  };
}

async function previewWeb(url: URL, ctx: Ctx, source: LinkSource = "web"): Promise<LinkPreview> {
  const response = await safeGet(url, {
    accept: `${HTML_ACCEPT},image/*;q=0.8`,
    maxBytes: MAX_IMAGE_BYTES,
    truncate: true,
    ...ctx,
  });
  const base = {
    pageUrl: cleanPageUrl(response.url),
    source,
    sourceLabel: response.url.hostname.replace(/^www\./, ""),
    title: null,
    imageAlt: null,
  };
  const statusProblem = problemForStatus(response.status);
  if (statusProblem) return { ...base, image: null, problem: statusProblem };
  // A link straight to a picture.
  const sniffed = sniffImage(response.body);
  const declared = String(response.headers["content-type"] ?? "").toLowerCase();
  if (!sniffed && declared.startsWith("image/")) return { ...base, image: null, problem: "image_type" };
  if (sniffed) {
    if (response.truncated) return { ...base, image: null, problem: "image_too_large" };
    return { ...base, image: { bytes: response.body, ...sniffed, url: response.url.href }, problem: null };
  }
  const html = htmlText(response.body.subarray(0, MAX_HTML_BYTES), response.headers["content-type"]);
  const meta = readMeta(html, response.url.href);
  const { image, problem } = await fetchImage(meta.images, ctx);
  return {
    ...base,
    pageUrl:
      meta.canonical && sameSite(meta.canonical, response.url) ? cleanPageUrl(new URL(meta.canonical)) : base.pageUrl,
    sourceLabel: meta.siteName ?? base.sourceLabel,
    title: tidyTitle(meta.title, meta.siteName, response.url.hostname),
    imageAlt: meta.imageAlt,
    image,
    problem,
  };
}

function sameSite(candidate: string, page: URL): boolean {
  try {
    const url = new URL(candidate);
    const root = (host: string) => host.split(".").slice(-2).join(".");
    return root(url.hostname) === root(page.hostname);
  } catch {
    return false;
  }
}

/**
 * The picture and credit behind a link. Throws LinkError only when there is nothing worth
 * saving (invalid_url, blocked_address); every other failure returns image null and a problem,
 * and the caller saves a link item.
 */
export async function previewLink(input: string, options: PreviewOptions = {}): Promise<LinkPreview> {
  const url = parseLinkInput(input);
  if (!url) throw new LinkError("invalid_url");
  checkUrl(url);
  const timeoutMs = options.timeoutMs ?? PREVIEW_TIMEOUT_MS;
  const signal = AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(options.signal ? [options.signal] : [])]);
  const ctx: Ctx = { signal, resolve: options.resolve ?? systemResolve, transport: options.transport ?? nodeTransport };
  const fallback = (problem: LinkProblem): LinkPreview => ({
    pageUrl: cleanPageUrl(url),
    source: sourceOf(url),
    sourceLabel: null,
    title: null,
    imageAlt: null,
    image: null,
    problem,
  });
  const work = (async () => {
    try {
      const source = sourceOf(url);
      if (source === "pinterest") return await previewPinterest(url, ctx);
      if (source === "instagram") return await previewInstagram(url, ctx);
      return await previewWeb(url, ctx);
    } catch (error) {
      if (!(error instanceof LinkError)) throw error;
      // The first host resolving to a private address: nothing worth saving.
      if (error.problem === "blocked_address" || error.problem === "invalid_url") throw error;
      return fallback(error.problem);
    }
  })();
  // Every read ends when `signal` aborts; this answers anyway if one ever does not.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<LinkPreview>((resolve) => {
    timer = setTimeout(() => resolve(fallback("timeout")), timeoutMs + PREVIEW_DEADLINE_GRACE_MS);
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

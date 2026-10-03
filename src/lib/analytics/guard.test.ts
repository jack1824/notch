import { describe, expect, it } from "vitest";
import { addressOf, EventGuard, fromOwnPage, RATE_PER_MINUTE, SALT_TTL_MS, VIEW_DEDUPE_MS, VISIT_TTL_MS } from "./guard";
import { MAX_EVENT_BODY, parseEventPayload } from "./payload";

function clock(start = 1_000_000) {
  let now = start;
  return { now: () => now, advance: (ms: number) => (now += ms) };
}

describe("EventGuard", () => {
  it("hashes visitors without keeping their address, and changes the salt every day", () => {
    const time = clock();
    const guard = new EventGuard(time.now);
    const a = guard.visitor("1.2.3.4", "Chrome");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toContain("1.2.3.4");
    expect(guard.visitor("1.2.3.4", "Chrome")).toBe(a);
    expect(guard.visitor("1.2.3.4", "Safari")).not.toBe(a);
    time.advance(SALT_TTL_MS);
    expect(guard.visitor("1.2.3.4", "Chrome")).not.toBe(a);
  });

  it("allows 60 requests a minute per visitor", () => {
    const time = clock();
    const guard = new EventGuard(time.now);
    for (let i = 0; i < RATE_PER_MINUTE; i++) expect(guard.allow("v")).toBe(true);
    expect(guard.allow("v")).toBe(false);
    expect(guard.allow("w")).toBe(true);
    time.advance(60_001);
    expect(guard.allow("v")).toBe(true);
  });

  it("dedupes a view of the same page for 30 minutes, and maps a page view's key for 2 hours", () => {
    const time = clock();
    const guard = new EventGuard(time.now);
    expect(guard.recentView("v", "o", null)).toBeNull();
    guard.rememberView("v", "o", null, 12);
    expect(guard.recentView("v", "o", null)).toBe(12);
    expect(guard.recentView("v", "o", "p")).toBeNull();
    guard.rememberVisit("key-1", { eventId: 12, ownerId: "o" });
    time.advance(VIEW_DEDUPE_MS);
    expect(guard.recentView("v", "o", null)).toBeNull();
    expect(guard.visitOf("key-1")).toEqual({ eventId: 12, ownerId: "o" });
    time.advance(VISIT_TTL_MS);
    expect(guard.visitOf("key-1")).toBeNull();
  });

  it("dedupes a click of the same page view for 10 seconds", () => {
    const time = clock();
    const guard = new EventGuard(time.now);
    expect(guard.repeatedClick("k", "pdf_download")).toBe(false);
    expect(guard.repeatedClick("k", "pdf_download")).toBe(true);
    expect(guard.repeatedClick("k", "contact_click")).toBe(false);
    time.advance(10_001);
    expect(guard.repeatedClick("k", "pdf_download")).toBe(false);
  });

  it("keeps its maps under their cap", () => {
    const guard = new EventGuard(clock().now);
    for (let i = 0; i < 10_050; i++) guard.rememberVisit(`k${i}`, { eventId: i, ownerId: "o" });
    expect(guard.visitOf("k0")).toBeNull();
    expect(guard.visitOf("k10049")).toEqual({ eventId: 10049, ownerId: "o" });
  });
});

describe("fromOwnPage and addressOf", () => {
  const post = (headers: Record<string, string>) => new Request("http://localhost:3000/api/events", { method: "POST", headers });

  it("takes same-origin posts and refuses other sites and scripts", () => {
    expect(fromOwnPage(post({ "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(fromOwnPage(post({ "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(fromOwnPage(post({ "sec-fetch-site": "same-site" }))).toBe(false);
    expect(fromOwnPage(post({ origin: "http://localhost:3000", host: "localhost:3000" }))).toBe(true);
    expect(fromOwnPage(post({ origin: "https://evil.example", host: "localhost:3000" }))).toBe(false);
    expect(fromOwnPage(post({}))).toBe(false);
  });

  it("reads the address from the proxy headers, else local", () => {
    expect(addressOf(post({ "x-forwarded-for": "9.9.9.9, 10.0.0.1" }))).toBe("9.9.9.9");
    expect(addressOf(post({ "x-real-ip": "8.8.8.8" }))).toBe("8.8.8.8");
    expect(addressOf(post({}))).toBe("local");
  });
});

describe("parseEventPayload", () => {
  const key = "0f8b4f0e-2b8a-4c1e-9d5e-1a2b3c4d5e6f";

  it("takes views, clicks and leaves in their shapes", () => {
    expect(parseEventPayload(JSON.stringify({ t: "view", u: "aditirao", p: null, s: "qr", k: key }))).toMatchObject({ t: "view", s: "qr" });
    expect(parseEventPayload(JSON.stringify({ t: "pdf_download", u: "aditirao", p: "monsoon", s: null, k: key }))).toMatchObject({ t: "pdf_download" });
    expect(parseEventPayload(JSON.stringify({ t: "leave", k: key, d: 5000, c: { application: 4000 } }))).toMatchObject({ d: 5000 });
  });

  it("refuses malformed, oversized and out-of-range bodies", () => {
    expect(parseEventPayload("not json")).toBeNull();
    expect(parseEventPayload(JSON.stringify({ t: "view", u: "studio", p: null, s: null, k: key }))).toBeNull();
    expect(parseEventPayload(JSON.stringify({ t: "view", u: "aditirao", p: "Bad Slug", s: null, k: key }))).toBeNull();
    expect(parseEventPayload(JSON.stringify({ t: "view", u: "aditirao", p: null, s: "brand", k: key }))).toBeNull();
    expect(parseEventPayload(JSON.stringify({ t: "leave", k: key, d: 8_000_000 }))).toBeNull();
    expect(parseEventPayload(JSON.stringify({ t: "leave", k: key, d: 1, c: Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`s${i}`, 1])) }))).toBeNull();
    expect(parseEventPayload(" ".repeat(MAX_EVENT_BODY + 1))).toBeNull();
  });
});

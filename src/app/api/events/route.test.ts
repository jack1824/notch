import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

// The event route on a store in a temporary folder: what a portfolio's visit tracker posts.
// Each case uses its own user agent, since views dedupe per visitor.

const CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
const PERSONA = "notch-persona";

let dir: string;
let route: typeof import("./route");
let db: typeof import("@/lib/store/db");
let agent = 0;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "notch-events-"));
  process.env.NOTCH_DATA_DIR = dir;
  db = await import("@/lib/store/db");
  route = await import("./route");
});

afterAll(async () => {
  delete process.env.NOTCH_DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

let ua = CHROME;
beforeEach(() => {
  ua = `${CHROME} test/${++agent}`;
});

function post(body: unknown, headers: Record<string, string> = {}, cookie?: string): NextRequest {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return new NextRequest("http://localhost:3000/api/events", {
    method: "POST",
    body: text,
    headers: { "content-type": "text/plain", "sec-fetch-site": "same-origin", "user-agent": ua, ...(cookie ? { cookie: `${PERSONA}=${cookie}` } : {}), ...headers },
  });
}

const key = () => crypto.randomUUID();
const count = async () => (await db.readTables()).events.length;
const last = async () => (await db.readTables()).events.at(-1)!;

describe("POST /api/events", () => {
  it("records a landing view with its source, as an anonymous visitor, with no cookie set", async () => {
    const before = await count();
    const response = await route.POST(post({ t: "view", u: "aditirao", p: null, s: "instagram", k: key() }));
    expect(response.status).toBe(204);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await count()).toBe(before + 1);
    expect(await last()).toMatchObject({ type: "view", source: "instagram", project_id: null, viewer_kind: "anonymous", stage_ms: null });
  });

  it("adds the visible time and chapter times on leave, and dedupes a second view within 30 minutes", async () => {
    const k = key();
    await route.POST(post({ t: "view", u: "aditirao", p: "monsoon-reworked-in-khadi", s: null, k }));
    const view = await last();
    expect(view.project_id).toBe("00000000-0000-4000-8000-000000000201");
    await route.POST(post({ t: "leave", k, d: 6000, c: { application: 5200 } }));
    expect((await db.readTables()).events.find((event) => event.id === view.id)).toMatchObject({ duration_ms: 6000, stage_ms: { application: 5200 } });
    const before = await count();
    const again = key();
    await route.POST(post({ t: "view", u: "aditirao", p: "monsoon-reworked-in-khadi", s: null, k: again }));
    expect(await count()).toBe(before);
    // The deduped view's leave still adds to the first.
    await route.POST(post({ t: "leave", k: again, d: 9000 }));
    expect((await db.readTables()).events.find((event) => event.id === view.id)?.duration_ms).toBe(9000);
  });

  it("records clicks once per page view in 10 seconds", async () => {
    const k = key();
    const before = await count();
    await route.POST(post({ t: "pdf_download", u: "aditirao", p: "monsoon-reworked-in-khadi", s: null, k }));
    await route.POST(post({ t: "pdf_download", u: "aditirao", p: "monsoon-reworked-in-khadi", s: null, k }));
    await route.POST(post({ t: "contact_click", u: "aditirao", p: null, s: null, k }));
    expect(await count()).toBe(before + 2);
  });

  it("records nothing for bots, Do Not Track, Global Privacy Control, the owner, or a page that is not published", async () => {
    const before = await count();
    ua = "curl/8.4.0";
    expect((await route.POST(post({ t: "view", u: "aditirao", p: null, s: "qr", k: key() }))).status).toBe(204);
    ua = `${CHROME} dnt`;
    await route.POST(post({ t: "view", u: "aditirao", p: null, s: "qr", k: key() }, { dnt: "1" }));
    await route.POST(post({ t: "view", u: "aditirao", p: null, s: "qr", k: key() }, { "sec-gpc": "1" }));
    ua = `${CHROME} owner`;
    await route.POST(post({ t: "view", u: "aditirao", p: null, s: "qr", k: key() }, {}, "aditirao"));
    await route.POST(post({ t: "view", u: "aditirao", p: "kolam-knitted", s: "qr", k: key() }));
    await route.POST(post({ t: "view", u: "nobody", p: null, s: "qr", k: key() }));
    expect(await count()).toBe(before);
  });

  it("marks another student's view as a student's", async () => {
    await route.POST(post({ t: "view", u: "aditirao", p: null, s: "linkedin", k: key() }, {}, "kabirmenon"));
    expect(await last()).toMatchObject({ viewer_kind: "student", source: "linkedin" });
  });

  it("refuses other sites, oversized and malformed bodies", async () => {
    const body = { t: "view", u: "aditirao", p: null, s: null, k: key() };
    expect((await route.POST(post(body, { "sec-fetch-site": "cross-site" }))).status).toBe(403);
    const bare = new NextRequest("http://localhost:3000/api/events", { method: "POST", body: JSON.stringify(body), headers: { "user-agent": ua } });
    expect((await route.POST(bare)).status).toBe(403);
    expect((await route.POST(post("x".repeat(3000)))).status).toBe(413);
    expect((await route.POST(post("{not json"))).status).toBe(400);
    expect((await route.POST(post({ t: "view", u: "aditirao", p: null, s: "brand", k: key() }))).status).toBe(400);
  });
});

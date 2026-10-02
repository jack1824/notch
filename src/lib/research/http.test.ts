import { describe, expect, it } from "vitest";
import { memoryBudget, memoryCache } from "./cache";
import { apiJson, cacheKey, SourceError, userAgent, type HttpDeps } from "./http";
import { NOW } from "./test-fixtures";

function deps(fetchImpl: typeof fetch, over: Partial<HttpDeps> = {}): HttpDeps {
  return { fetch: fetchImpl, now: () => NOW, sleep: async () => undefined, cache: memoryCache(() => NOW), budget: memoryBudget(() => NOW), contact: "https://github.com/jack1824/notch", ...over };
}

function counting(body: unknown = { ok: true }, init: ResponseInit = {}) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn = (async (input: RequestInfo | URL, request?: RequestInit) => {
    calls.push({ url: String(input), init: request });
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" }, ...init });
  }) as typeof fetch;
  return { fn, calls };
}

const signal = () => new AbortController().signal;

describe("apiJson", () => {
  it("refuses a host that is not the source's own, before any request", async () => {
    const { fn, calls } = counting();
    await expect(apiJson({ source: "vam", url: "https://evil.example/v2/objects/search", signal: signal(), cacheDays: 0 }, deps(fn))).rejects.toMatchObject({ kind: "refused" });
    await expect(apiJson({ source: "vam", url: "http://api.vam.ac.uk/v2/objects/search", signal: signal(), cacheDays: 0 }, deps(fn))).rejects.toMatchObject({ kind: "refused" });
    expect(calls).toHaveLength(0);
  });

  it("says who Notch is, with the project as the contact (never an email)", async () => {
    const { fn, calls } = counting();
    await apiJson({ source: "crossref", url: "https://api.crossref.org/works?query.bibliographic=ajrakh", signal: signal(), cacheDays: 0 }, deps(fn));
    expect((calls[0].init?.headers as Record<string, string>)["user-agent"]).toBe(userAgent("https://github.com/jack1824/notch"));
    expect(userAgent("https://github.com/jack1824/notch")).not.toMatch(/@/);
  });

  it("answers from the cache for the source's days, so a repeat makes no request and takes no budget", async () => {
    const { fn, calls } = counting({ n: 1 });
    const d = deps(fn);
    const request = { source: "web" as const, url: "https://api.tavily.com/search", method: "POST" as const, body: { query: "ajrakh" }, signal: signal(), cacheDays: 7, budget: "tavily" as const };
    await apiJson(request, d);
    await apiJson(request, d);
    expect(calls).toHaveLength(1);
    expect(await d.budget.left("tavily")).toBe(29);
  });

  it("leaves secrets out of the cache key", () => {
    const a = cacheKey({ source: "youtube", url: "https://www.googleapis.com/youtube/v3/search?q=x&key=SECRET1", secretParams: ["key"] });
    const b = cacheKey({ source: "youtube", url: "https://www.googleapis.com/youtube/v3/search?q=x&key=SECRET2", secretParams: ["key"] });
    expect(a).toBe(b);
    expect(a).not.toContain("SECRET");
  });

  it("skips a source over its budget with a budget error", async () => {
    const { fn, calls } = counting();
    const budget = memoryBudget(() => NOW);
    for (let i = 0; i < 30; i++) await budget.take("tavily");
    await expect(apiJson({ source: "web", url: "https://api.tavily.com/search", method: "POST", body: {}, signal: signal(), cacheDays: 7, budget: "tavily" }, deps(fn, { budget }))).rejects.toMatchObject({ kind: "budget" });
    expect(calls).toHaveLength(0);
  });

  it("waits once for a short Retry-After, and gives up on a long one", async () => {
    let n = 0;
    const slept: number[] = [];
    const flaky = (async () => {
      n += 1;
      return n === 1 ? new Response("busy", { status: 429, headers: { "retry-after": "1" } }) : new Response(JSON.stringify({ ok: 1 }), { status: 200 });
    }) as unknown as typeof fetch;
    await expect(apiJson({ source: "met", url: "https://collectionapi.metmuseum.org/public/collection/v1.1/search?q=x", signal: signal(), cacheDays: 0 }, deps(flaky, { sleep: async (ms) => void slept.push(ms) }))).resolves.toEqual({ ok: 1 });
    expect(slept).toEqual([1000]);
    const slow = (async () => new Response("busy", { status: 429, headers: { "retry-after": "60" } })) as unknown as typeof fetch;
    await expect(apiJson({ source: "met", url: "https://collectionapi.metmuseum.org/public/collection/v1.1/search?q=y", signal: signal(), cacheDays: 0 }, deps(slow))).rejects.toBeInstanceOf(SourceError);
  });

  it("refuses an answer over its size cap, and one that is not JSON", async () => {
    const big = counting("x".repeat(2_000));
    await expect(apiJson({ source: "met", url: "https://collectionapi.metmuseum.org/x", signal: signal(), cacheDays: 0, maxBytes: 100 }, deps(big.fn))).rejects.toMatchObject({ message: "response too large" });
    const html = (async () => new Response("<html></html>", { status: 200 })) as unknown as typeof fetch;
    await expect(apiJson({ source: "met", url: "https://collectionapi.metmuseum.org/y", signal: signal(), cacheDays: 0 }, deps(html))).rejects.toMatchObject({ kind: "error" });
  });

  it("reports a stopped request as a timeout", async () => {
    const controller = new AbortController();
    controller.abort();
    const never = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.signal?.aborted) throw new DOMException("aborted", "AbortError");
      return new Response("{}");
    }) as unknown as typeof fetch;
    await expect(apiJson({ source: "met", url: "https://collectionapi.metmuseum.org/z", signal: controller.signal, cacheDays: 0 }, deps(never))).rejects.toMatchObject({ kind: "timeout" });
  });

  it("spends nothing when the run stopped before a paid search went out", async () => {
    const { fn, calls } = counting();
    const d = deps(fn);
    const controller = new AbortController();
    controller.abort();
    const request = { source: "web" as const, url: "https://api.tavily.com/search", method: "POST" as const, body: { query: "ajrakh" }, signal: controller.signal, cacheDays: 7, budget: "tavily" as const };
    await expect(apiJson(request, d)).rejects.toMatchObject({ kind: "timeout" });
    expect(calls).toHaveLength(0);
    expect(await d.budget.left("tavily")).toBe(30);
  });

  it("keeps a paid search that was stopped in flight: the run stops at once, the answer lands in the cache, asking again pays nothing", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const calls: RequestInit[] = [];
    const slow = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      calls.push(init ?? {});
      await gate;
      if (init?.signal?.aborted) throw new DOMException("aborted", "AbortError");
      return new Response(JSON.stringify({ results: [{ title: "Test" }] }), { status: 200, headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
    const d = deps(slow);
    const controller = new AbortController();
    const request = { source: "web" as const, url: "https://api.tavily.com/search", method: "POST" as const, body: { query: "ajrakh" }, cacheDays: 7, budget: "tavily" as const };
    const first = apiJson({ ...request, signal: controller.signal }, d);
    controller.abort();
    await expect(first).rejects.toMatchObject({ kind: "timeout" });
    release();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(await apiJson({ ...request, signal: signal() }, d)).toEqual({ results: [{ title: "Test" }] });
    expect(calls).toHaveLength(1);
    expect(await d.budget.left("tavily")).toBe(29);
  });
});

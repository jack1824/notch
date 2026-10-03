import { preload, removeBackground, type Config } from "@imgly/background-removal";
import {
  ASSET_CACHE,
  CHECKED_HEADER,
  chunkUrls,
  downloadBytes,
  expectedHash,
  hex,
  isAssetUrl,
  maxBytes,
  PUBLIC_PATH,
  RESOURCES_URL,
  type CutoutModel,
  type ResourceEntry,
} from "./assets";
import { classifyCutoutFailure, CutoutError, type CutoutFailureKind } from "./failure";
import { fitWithin } from "./model";
import { stepOf } from "./progress";
import type { CutoutJob, CutoutMessage, CutoutRequest } from "./protocol";

// The cut-out worker (docs/plans/round3/m7.md, Part B): removes a photo's background with
// @imgly/background-removal off the main thread, so the page keeps drawing and answering
// while the tool downloads and works. Started by ./client.ts as a module worker; the tool is
// loaded on the first photo and kept for the next (the client ends the worker once nothing
// waits on it, which frees the model's memory on a phone).
//
// The files: the library fetches its manifest, runtime and model from IMG.LY's data CDN
// with the global fetch. Inside this worker only, fetch is replaced: every file under the
// pinned path is fetched here, counted in the download the page shows, checked against its
// SHA-256 (./assets.ts) and kept in CacheStorage with the hash, so the second visit reads it
// from the browser (and works offline). A file that does not match is refused and the load
// fails as a network failure. Every other address goes to the browser's own fetch.
//
// Photos run one at a time, in order. A photo the page cancelled is skipped if it has not
// started. The library memoizes its loaded model by the configuration it is given (as JSON,
// so functions drop out): one configuration object per model, whose progress callback
// reports the steps of whichever photo is running (currentJob).

const scope = globalThis as unknown as {
  postMessage(message: CutoutMessage, transfer?: Transferable[]): void;
  addEventListener(type: "message", listener: (event: MessageEvent<CutoutRequest>) => void): void;
  location: Location;
};

// The library asks the runtime for one thread per core, which needs a cross-origin isolated
// page (SharedArrayBuffer); the Studio is not one, so the runtime would warn and use one
// thread anyway. Saying so up front keeps it quiet.
if (!globalThis.crossOriginIsolated) {
  try {
    Object.defineProperty(navigator, "hardwareConcurrency", { value: 1, configurable: true });
  } catch {
    // The warning is all that is lost.
  }
}

function post(message: CutoutMessage, transfer?: Transferable[]) {
  scope.postMessage(message, transfer);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// ---------------------------------------------------------------------------------------
// The checked files
// ---------------------------------------------------------------------------------------

const nativeFetch: typeof fetch = globalThis.fetch.bind(globalThis);

async function openCache(): Promise<Cache | null> {
  try {
    return await caches.open(ASSET_CACHE);
  } catch {
    // No cache (some private windows): everything downloads on each visit.
    return null;
  }
}

async function sha256(bytes: ArrayBuffer): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", bytes));
}

/** Bytes counted towards the download the page shows, and who to tell. */
let loadedBytes = 0;
const counted = new Set<string>();
let onLoaded: (loaded: number) => void = () => {};

function count(url: string, bytes: number) {
  if (counted.has(url)) return;
  counted.add(url);
  loadedBytes += bytes;
  onLoaded(loadedBytes);
}

/** A copy this worker checked on an earlier visit, checked again (cheap next to the download). */
async function cachedAsset(cache: Cache | null, url: string, hash: string): Promise<ArrayBuffer | null> {
  if (!cache) return null;
  try {
    const hit = await cache.match(url);
    if (!hit || hit.headers.get(CHECKED_HEADER) !== hash) return null;
    const bytes = await hit.arrayBuffer();
    if ((await sha256(bytes)) === hash) return bytes;
    await cache.delete(url);
  } catch {
    // Download it instead.
  }
  return null;
}

/** Downloads one file, counting the bytes as they arrive, and checks it against its hash. */
async function downloadAsset(url: string, hash: string): Promise<ArrayBuffer> {
  if (!navigator.onLine) throw new CutoutError("network", "Offline");
  let response: Response;
  try {
    response = await nativeFetch(url, { mode: "cors", credentials: "omit" });
  } catch (error) {
    throw new CutoutError("network", `The background tool did not download: ${messageOf(error)}`);
  }
  if (!response.ok || !response.body) throw new CutoutError("network", `The background tool did not download (status ${response.status})`);
  const limit = maxBytes(url);
  const parts: Uint8Array[] = [];
  let received = 0;
  const reader = response.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > limit) throw new CutoutError("network", "A background tool file is larger than the pinned build");
      parts.push(value);
      loadedBytes += value.byteLength;
      onLoaded(loadedBytes);
    }
  } catch (error) {
    if (error instanceof CutoutError) throw error;
    throw new CutoutError("network", `The background tool did not download: ${messageOf(error)}`);
  }
  counted.add(url);
  const bytes = new Uint8Array(received);
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.byteLength;
  }
  if ((await sha256(bytes.buffer)) !== hash) {
    throw new CutoutError("network", "A background tool file does not match the pinned build");
  }
  return bytes.buffer;
}

/** The manifest, read once per worker (the library asks for it once per file). */
let manifest: Promise<ArrayBuffer> | null = null;

async function checkedAsset(url: string): Promise<ArrayBuffer> {
  const hash = expectedHash(url);
  if (!hash) throw new CutoutError("network", `${url} is not part of the pinned build`);
  const cache = await openCache();
  const hit = await cachedAsset(cache, url, hash);
  if (hit) {
    count(url, hit.byteLength);
    return hit;
  }
  const bytes = await downloadAsset(url, hash);
  const type = url === RESOURCES_URL ? "application/json" : "application/octet-stream";
  await cache?.put(url, new Response(bytes, { headers: { "Content-Type": type, [CHECKED_HEADER]: hash } })).catch(() => {});
  return bytes;
}

function assetBytes(url: string): Promise<ArrayBuffer> {
  if (url !== RESOURCES_URL) return checkedAsset(url);
  manifest ??= checkedAsset(url).catch((error: unknown) => {
    manifest = null;
    throw error;
  });
  return manifest;
}

// The library's fetches go through the check; everything else is the browser's own fetch.
globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = input instanceof Request ? input.url : String(input);
  if (!isAssetUrl(url)) return nativeFetch(input, init);
  const bytes = await assetBytes(url.split(/[?#]/)[0]);
  // A copy each time: the library reads the body once.
  return new Response(bytes.slice(0), { status: 200, headers: { "Content-Type": "application/octet-stream" } });
};

/** Whether every file the model needs is in the cache already, checked. */
async function allCached(urls: readonly string[]): Promise<boolean> {
  const cache = await openCache();
  if (!cache) return false;
  try {
    const hits = await Promise.all(urls.map(async (url) => (await cache.match(url))?.headers.get(CHECKED_HEADER) === expectedHash(url)));
    return hits.every(Boolean);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------------------
// The tool
// ---------------------------------------------------------------------------------------

/** The photo running now: the library's progress callback reports its steps. */
let currentJob: number | null = null;
let inferenceStarted = 0;
let inferenceMs = 0;

function onProgress(key: string) {
  const step = stepOf(key);
  if (!step || currentJob === null) return;
  if (step === "inference") inferenceStarted = performance.now();
  if (step === "mask" && inferenceStarted > 0) inferenceMs = performance.now() - inferenceStarted;
  post({ type: "step", id: currentJob, step });
}

const configs = new Map<CutoutModel, Config>();

/** One configuration per model, so the library's memo finds the model it loaded. */
function configFor(model: CutoutModel): Config {
  let config = configs.get(model);
  if (!config) {
    config = {
      publicPath: PUBLIC_PATH,
      model,
      device: "cpu",
      rescale: true,
      output: { format: "image/webp", quality: 0.9 },
      progress: onProgress,
    };
    configs.set(model, config);
  }
  return config;
}

let loading: { model: CutoutModel; ready: Promise<void> } | null = null;

/** The tool for a model, loaded once per worker. A failed load is not retried here: the client starts a new worker. */
function loadTool(model: CutoutModel): Promise<void> {
  if (loading?.model === model) return loading.ready;
  const ready = (async () => {
    const total = downloadBytes(model);
    loadedBytes = 0;
    counted.clear();
    let lastShare = -1;
    onLoaded = (loaded) => {
      const share = Math.floor((loaded / total) * 100);
      if (share === lastShare && loaded < total) return;
      lastShare = share;
      post({ type: "download", loaded: Math.min(loaded, total) });
    };
    // The manifest first: it says which chunks the model needs, to tell whether they are all here.
    const bytes = await assetBytes(RESOURCES_URL);
    let urls: string[];
    try {
      urls = chunkUrls(JSON.parse(new TextDecoder().decode(bytes)) as Record<string, ResourceEntry>, model);
    } catch (error) {
      throw new CutoutError("network", `The background tool's manifest is not readable: ${messageOf(error)}`);
    }
    post({ type: "model", model, bytes: total, cached: await allCached([RESOURCES_URL, ...urls]) });
    onLoaded(loadedBytes);
    await preload(configFor(model));
    onLoaded(total);
  })();
  loading = { model, ready };
  return ready;
}

// ---------------------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------------------

/** The photo's pixels, scaled to fit `edge`, as the raw RGBA blob the library reads without decoding again. */
async function pixelsOf(src: string, edge: number): Promise<{ blob: Blob; width: number; height: number }> {
  const url = new URL(src, scope.location.href);
  if (url.origin !== scope.location.origin) throw new CutoutError("decode", "The photo is not on this site");
  let response: Response;
  try {
    response = await nativeFetch(url, { credentials: "same-origin" });
  } catch (error) {
    throw new CutoutError(navigator.onLine ? "failed" : "network", `The photo did not load: ${messageOf(error)}`);
  }
  if (!response.ok) throw new CutoutError("decode", `The photo did not load (status ${response.status})`);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(await response.blob());
  } catch (error) {
    throw new CutoutError("decode", `The photo could not be decoded: ${messageOf(error)}`);
  }
  const { width, height } = fitWithin(bitmap.width, bitmap.height, edge);
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) throw new CutoutError("unsupported", "No 2D canvas in this worker");
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const { data } = context.getImageData(0, 0, width, height);
  return { blob: new Blob([data.buffer as ArrayBuffer], { type: `image/x-rgba8;width=${width};height=${height}` }), width, height };
}

const cancelled = new Set<number>();
let queue: Promise<void> = Promise.resolve();

function fail(id: number, stage: "load" | "run", error: unknown) {
  const message = messageOf(error);
  const kind: CutoutFailureKind = error instanceof CutoutError ? error.kind : classifyCutoutFailure(stage, message, navigator.onLine);
  post({ type: "error", id, kind, stage, message });
}

async function handle(job: CutoutJob) {
  const dropped = () => cancelled.delete(job.id);
  if (dropped()) return;
  try {
    await loadTool(job.model);
  } catch (error) {
    if (!dropped()) fail(job.id, "load", error);
    return;
  }
  if (dropped()) return;
  currentJob = job.id;
  inferenceStarted = 0;
  inferenceMs = 0;
  try {
    post({ type: "step", id: job.id, step: "decode" });
    const { blob, width, height } = await pixelsOf(job.src, job.edge);
    const result = await removeBackground(blob, configFor(job.model));
    const image = await result.arrayBuffer();
    post({ type: "result", id: job.id, image, mime: result.type || "image/png", width, height, inferenceMs: Math.round(inferenceMs) }, [image]);
  } catch (error) {
    fail(job.id, "run", error);
  } finally {
    currentJob = null;
  }
}

scope.addEventListener("message", (event) => {
  const request = event.data;
  if (request?.type === "cancel") {
    cancelled.add(request.id);
    return;
  }
  if (request?.type !== "cut") return;
  queue = queue.then(() => handle(request));
});

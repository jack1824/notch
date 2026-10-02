import { env, pipeline, RawImage, type DepthEstimationPipeline, type ProgressInfo } from "@huggingface/transformers";
import { classifyDepthFailure, DepthError, type DepthFailureKind } from "./failure";
import { chooseVariant, DEPTH_MODEL_ID, DEPTH_MODEL_REVISION, DEPTH_VARIANTS, modelFileUrl, type DepthVariant } from "./model";
import type { DepthEstimate, DepthMessage, DepthRequest } from "./protocol";
import { hex, runtimeFileAt, runtimeTransferBytes, transferSoFar, type RuntimeFile } from "./runtime";
import { smoothDepth, smoothingFor } from "./smooth";

// The depth worker (docs/SCREENS.md §9): runs Depth Anything off the main thread, so the
// page keeps drawing and answering while the model downloads and measures. Started by
// ./client.ts as a module worker. One model per worker, loaded on the first request and
// kept for the next photo (the client ends the worker once it has nothing waiting).
//
// Requests run one at a time, in order. A request the page has cancelled (a newer photo
// replaced it) is skipped if it has not started measuring. News about the model (its size,
// the download) names no request: every photo waiting on the load shows it.
//
// The runtime: Transformers.js would fetch ONNX Runtime's WebAssembly and its loader from
// jsDelivr. This worker fetches them itself first, counts them in the download, checks each
// against its pinned SHA-256 (./runtime.ts) and hands the library the checked copies, so
// nothing from the CDN runs unchecked. They are kept in their own browser cache.

// Only the hub: there is no model folder on our own server to try first.
env.allowLocalModels = false;

/** Where the checked runtime files are kept between visits. */
const RUNTIME_CACHE = "notch-depth-runtime";
/** Marks a cached copy this worker checked, so it is not hashed again on every visit. */
const CHECKED_HEADER = "x-notch-sha256";

/** The worker's global scope, typed by what this file uses (the DOM lib types `self` as a window). */
const scope = globalThis as unknown as {
  postMessage(message: DepthMessage, transfer?: Transferable[]): void;
  addEventListener(type: "message", listener: (event: MessageEvent<DepthRequest>) => void): void;
};

function post(message: DepthMessage, transfer?: Transferable[]) {
  scope.postMessage(message, transfer);
}

interface GpuNavigator {
  gpu?: { requestAdapter(): Promise<{ features: { has(name: string): boolean } } | null> };
}

/** Whether this browser offers WebGPU with half floats. */
async function gpuSupport(): Promise<{ adapter: boolean; f16: boolean }> {
  try {
    const adapter = await (navigator as Navigator & GpuNavigator).gpu?.requestAdapter();
    return { adapter: Boolean(adapter), f16: Boolean(adapter?.features.has("shader-f16")) };
  } catch {
    return { adapter: false, f16: false };
  }
}

async function openCache(name: string): Promise<Cache | null> {
  try {
    return await caches.open(name);
  } catch {
    // No cache (a private window in some browsers): everything downloads each visit.
    return null;
  }
}

// ---------------------------------------------------------------------------------------
// The runtime
// ---------------------------------------------------------------------------------------

interface RuntimeUrls {
  wasm: { url: string; entry: RuntimeFile };
  mjs: { url: string; entry: RuntimeFile };
}

let chosenRuntime: RuntimeUrls | null = null;

/**
 * The runtime files the library chose for this browser (it sets their addresses when it
 * loads), read once, before this worker replaces them with the checked copies.
 */
function runtimeUrls(): RuntimeUrls {
  chosenRuntime ??= (() => {
    const paths = env.backends.onnx.wasm?.wasmPaths;
    const at = (path: unknown) => {
      const url = path instanceof URL ? path.href : typeof path === "string" ? path : "";
      const entry = runtimeFileAt(url);
      if (!entry) throw new DepthError("failed", `The depth runtime is not the pinned build (${url || "no address"})`);
      return { url, entry };
    };
    if (!paths || typeof paths !== "object") throw new DepthError("failed", "The depth runtime has no file addresses");
    return { wasm: at(paths.wasm), mjs: at(paths.mjs) };
  })();
  return chosenRuntime;
}

async function sha256(bytes: ArrayBuffer): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", bytes));
}

/** A cached copy this worker checked before, or null. */
async function cachedRuntimeFile(cache: Cache | null, url: string, entry: RuntimeFile): Promise<ArrayBuffer | null> {
  if (!cache) return null;
  try {
    const hit = await cache.match(url);
    if (!hit || hit.headers.get(CHECKED_HEADER) !== entry.sha256) return null;
    const bytes = await hit.arrayBuffer();
    // Cheap enough to check again, and a damaged copy is fetched afresh.
    if (bytes.byteLength === entry.bytes && (await sha256(bytes)) === entry.sha256) return bytes;
    await cache.delete(url);
  } catch {
    // Read it from the network instead.
  }
  return null;
}

async function runtimeIsCached(): Promise<boolean> {
  const cache = await openCache(RUNTIME_CACHE);
  if (!cache) return false;
  try {
    const { wasm, mjs } = runtimeUrls();
    const hits = await Promise.all(
      [wasm, mjs].map(async ({ url, entry }) => (await cache.match(url))?.headers.get(CHECKED_HEADER) === entry.sha256),
    );
    return hits.every(Boolean);
  } catch {
    return false;
  }
}

/** Downloads a runtime file, reporting the bytes that arrived, and checks it against its hash. */
async function fetchRuntimeFile(url: string, entry: RuntimeFile, onBytes: (decoded: number) => void): Promise<ArrayBuffer> {
  let response: Response;
  try {
    response = await fetch(url, { mode: "cors", credentials: "omit" });
  } catch (error) {
    throw new DepthError("network", `The depth runtime did not download: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!response.ok || !response.body) throw new DepthError("network", `The depth runtime did not download (${response.status})`);
  const out = new Uint8Array(entry.bytes);
  const reader = response.body.getReader();
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (received + value.byteLength > entry.bytes) throw new DepthError("network", `${entry.name} is larger than the pinned build`);
      out.set(value, received);
      received += value.byteLength;
      onBytes(received);
    }
  } catch (error) {
    if (error instanceof DepthError) throw error;
    throw new DepthError("network", `The depth runtime did not download: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (received !== entry.bytes || (await sha256(out.buffer)) !== entry.sha256) {
    throw new DepthError("network", `${entry.name} does not match the pinned build`);
  }
  return out.buffer;
}

let runtime: Promise<void> | null = null;

/**
 * The checked runtime, handed to the library: the WebAssembly as bytes and the loader as a
 * blob URL, so neither is fetched again by the library. Once per worker.
 */
function prepareRuntime(onLoaded: (bytes: number) => void): Promise<void> {
  runtime ??= (async () => {
    const cache = await openCache(RUNTIME_CACHE);
    const { wasm: wasmFile, mjs: mjsFile } = runtimeUrls();
    const files = [wasmFile, mjsFile];
    const done = new Array<number>(files.length).fill(0);
    const report = () => onLoaded(done.reduce((sum, value) => sum + value, 0));
    const [wasm, mjs] = await Promise.all(
      files.map(async ({ url, entry }, index) => {
        let bytes = await cachedRuntimeFile(cache, url, entry);
        if (!bytes) {
          bytes = await fetchRuntimeFile(url, entry, (decoded) => {
            done[index] = transferSoFar(entry, decoded);
            report();
          });
          const type = entry.name.endsWith(".wasm") ? "application/wasm" : "text/javascript";
          await cache?.put(url, new Response(bytes, { headers: { "Content-Type": type, [CHECKED_HEADER]: entry.sha256 } })).catch(() => {});
        }
        done[index] = entry.transferBytes;
        report();
        return bytes;
      }),
    );
    const wasmEnv = env.backends.onnx.wasm;
    if (!wasmEnv) throw new DepthError("unsupported", "No WebAssembly backend");
    wasmEnv.wasmBinary = wasm;
    // Only the loader's address is given, as a blob of the checked copy: the library preloads
    // the runtime only when both addresses are set, so it fetches nothing, and the runtime
    // takes the WebAssembly bytes above instead of a file.
    wasmEnv.wasmPaths = { mjs: URL.createObjectURL(new Blob([mjs], { type: "text/javascript" })) };
    // Copies the library cached unchecked before this worker took over are no longer read.
    const libraryCache = await openCache(env.cacheKey);
    await Promise.all(files.map(({ url }) => libraryCache?.delete(url).catch(() => false)));
  })().catch((error: unknown) => {
    runtime = null;
    throw error;
  });
  return runtime;
}

// ---------------------------------------------------------------------------------------
// The model
// ---------------------------------------------------------------------------------------

/** Whether the browser cache already holds the variant's weights. */
async function modelIsCached(variant: DepthVariant): Promise<boolean> {
  const cache = await openCache(env.cacheKey);
  if (!cache) return false;
  try {
    const hits = await Promise.all(variant.files.map((file) => cache.match(modelFileUrl(file))));
    return hits.every(Boolean);
  } catch {
    return false;
  }
}

interface Loaded {
  estimate: DepthEstimationPipeline;
  variant: DepthVariant;
}

let model: Promise<Loaded> | null = null;
let runtimeReady = false;

async function create(variant: DepthVariant): Promise<Loaded> {
  let runtimeBytes = 0;
  if (!runtimeReady) {
    const { wasm, mjs } = runtimeUrls();
    runtimeBytes = runtimeTransferBytes([wasm.entry, mjs.entry]);
  }
  const [runtimeCached, weightsCached] = await Promise.all([runtimeReady || runtimeIsCached(), modelIsCached(variant)]);
  const total = runtimeBytes + variant.bytes;
  post({ type: "model", device: variant.device, bytes: total, cached: Boolean(runtimeCached) && weightsCached });

  // A message every 1% (or on the last byte) is plenty.
  let lastShare = -1;
  const report = (loaded: number) => {
    const share = Math.floor((loaded / total) * 100);
    if (share === lastShare && loaded < total) return;
    lastShare = share;
    post({ type: "download", loaded });
  };

  if (!runtimeReady) {
    await prepareRuntime(report);
    runtimeReady = true;
  }
  const progress = (info: ProgressInfo) => {
    if (info.status === "progress_total") report(runtimeBytes + info.loaded);
  };
  const estimate = (await pipeline("depth-estimation", DEPTH_MODEL_ID, {
    device: variant.device,
    dtype: variant.dtype,
    revision: DEPTH_MODEL_REVISION,
    progress_callback: progress,
  })) as DepthEstimationPipeline;
  return { estimate, variant };
}

/** The model, loaded once: on the GPU when it can be, else (or if that fails) on the CPU. */
function loadModel(): Promise<Loaded> {
  model ??= (async () => {
    const variant = chooseVariant(await gpuSupport());
    if (variant.device === "wasm") return create(variant);
    try {
      return await create(variant);
    } catch (error) {
      // A download that failed fails on the CPU too; anything else gets the CPU's chance.
      if (error instanceof DepthError && error.kind === "network") throw error;
      return create(DEPTH_VARIANTS.wasm);
    }
  })().catch((error: unknown) => {
    // Let the next photo try again (a dropped connection, say).
    model = null;
    throw error;
  });
  return model;
}

/** The model on the CPU from now on, for a GPU that loaded it but could not run it. */
function fallBackToCpu(): Promise<Loaded> {
  model = create(DEPTH_VARIANTS.wasm).catch((error: unknown) => {
    model = null;
    throw error;
  });
  return model;
}

// ---------------------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------------------

/** Requests the page no longer wants. */
const cancelled = new Set<number>();
let queue: Promise<void> = Promise.resolve();

function failure(id: number, stage: "load" | "run", error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const kind: DepthFailureKind = error instanceof DepthError ? error.kind : classifyDepthFailure(stage, message, navigator.onLine);
  post({ type: "error", id, kind, message });
}

async function handle({ id, pixels, width, height }: DepthEstimate) {
  // Whether the page cancelled this request (and forgets it, once asked).
  const dropped = () => cancelled.delete(id);
  if (dropped()) return;
  let loaded: Loaded;
  try {
    loaded = await loadModel();
  } catch (error) {
    if (!dropped()) failure(id, "load", error);
    return;
  }
  // The load may have taken a minute; a newer photo is measured instead.
  if (dropped()) return;
  post({ type: "compute", id });
  const image = new RawImage(new Uint8ClampedArray(pixels), width, height, 4);
  let output;
  try {
    try {
      output = await loaded.estimate(image);
    } catch (error) {
      if (loaded.variant.device !== "webgpu") throw error;
      try {
        loaded = await fallBackToCpu();
      } catch (loadError) {
        failure(id, "load", loadError);
        return;
      }
      post({ type: "compute", id });
      output = await loaded.estimate(image);
    }
    if (dropped()) return;
    const { depth } = output;
    if (depth.channels !== 1) throw new Error(`Expected a one-channel depth map, got ${depth.channels}`);
    const map = smoothDepth(Uint8Array.from(depth.data), depth.width, depth.height, smoothingFor(depth.width, depth.height));
    const buffer = map.buffer as ArrayBuffer;
    post({ type: "result", id, depth: buffer, width: depth.width, height: depth.height, device: loaded.variant.device }, [buffer]);
  } catch (error) {
    failure(id, "run", error);
  }
}

scope.addEventListener("message", (event) => {
  const request = event.data;
  if (request?.type === "cancel") {
    cancelled.add(request.id);
    return;
  }
  if (request?.type !== "estimate") return;
  queue = queue.then(() => handle(request));
});

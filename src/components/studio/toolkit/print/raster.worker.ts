import { renderRaster, type RasterJobMessage, type RasterReply } from "./raster";

// The export worker (docs/BRANCH_AI_PLAN.md §4.1: "large exports rendered in a Web Worker with
// OffscreenCanvas"): draws the print file band by band off the main thread, so the tool
// stays responsive while a metre of fabric at 300 DPI is made, and reports progress after
// each band. One job per worker; the page ends the worker to stop a job. Started by
// ./raster-client.ts as a module worker.

/** The worker's global scope, typed by what this file uses (the DOM lib types `self` as a window). */
const scope = globalThis as unknown as {
  postMessage(message: RasterReply): void;
  addEventListener(type: "message", listener: (event: MessageEvent<RasterJobMessage>) => void): void;
};

scope.addEventListener("message", async (event) => {
  const job = event.data;
  try {
    if (typeof OffscreenCanvas === "undefined") {
      scope.postMessage({ type: "error", message: "no-offscreen" });
      return;
    }
    const blob = await renderRaster(
      job,
      (width, height) => new OffscreenCanvas(width, height),
      (done) => scope.postMessage({ type: "progress", done }),
    );
    scope.postMessage({ type: "done", blob });
  } catch (error) {
    scope.postMessage({ type: "error", message: error instanceof Error ? error.message : "The file was not made." });
  } finally {
    if (job.tile.kind === "motif") job.tile.motif.close();
    else job.tile.image.close();
  }
});

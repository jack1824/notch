import "client-only";

import { FPS } from "@/lib/motion/camera";
import { baseVideoType, pickRecordingType, VIDEO_BITS_PER_SECOND, type VideoType } from "@/lib/motion/formats";
import { withWebmDuration } from "@/lib/motion/video";
import type { AdScene } from "./scene";

// Films the scene's canvas into a video with MediaRecorder (docs/SCREENS.md §9): MP4 where
// the browser records it, else WebM. MediaRecorder stamps frames as they arrive, so the ad
// plays through once in real time, from the first frame to the last (which meets the first,
// so the video loops cleanly). A WebM recording gets its length written in afterwards.

export interface Recording {
  blob: Blob;
  type: VideoType;
  durationMs: number;
}

/** A recording that could not start or broke off, with the sentence the tool shows. */
export class RecordingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RecordingError";
  }
}

/** The type this browser will record, or null when it cannot record a canvas. */
export function recordingType(): string | null {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement.prototype.captureStream !== "function") return null;
  return pickRecordingType((type) => MediaRecorder.isTypeSupported(type));
}

/**
 * Plays the ad once on the scene while recording it. `onProgress` gets the seconds done.
 * Aborting the signal stops it; the promise then rejects with the signal's reason.
 */
export function recordAd(
  scene: AdScene,
  lengthS: number,
  onProgress: (seconds: number) => void,
  signal: AbortSignal,
): Promise<Recording> {
  return new Promise<Recording>((resolve, reject) => {
    const mimeType = recordingType();
    const type = mimeType ? baseVideoType(mimeType) : null;
    if (!mimeType || !type) {
      reject(new RecordingError("This browser cannot record video. Try Chrome, Edge or Safari."));
      return;
    }
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }

    const stream = scene.canvas.captureStream(FPS);
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: VIDEO_BITS_PER_SECOND });
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      reject(new RecordingError("This browser cannot record video. Try Chrome, Edge or Safari."));
      return;
    }

    const chunks: Blob[] = [];
    let frame = 0;
    let started = 0;
    let stoppedAt = 0;
    let failed = false;

    const cleanUp = () => {
      cancelAnimationFrame(frame);
      stream.getTracks().forEach((track) => track.stop());
      signal.removeEventListener("abort", onAbort);
    };
    const onAbort = () => {
      cancelAnimationFrame(frame);
      if (recorder.state !== "inactive") recorder.stop();
    };
    signal.addEventListener("abort", onAbort);

    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    });
    recorder.addEventListener("error", () => {
      failed = true;
      if (recorder.state !== "inactive") recorder.stop();
    });
    recorder.addEventListener("stop", () => {
      cleanUp();
      if (signal.aborted) {
        reject(signal.reason);
        return;
      }
      if (failed || chunks.length === 0) {
        reject(new RecordingError("The recording broke off. Try rendering again."));
        return;
      }
      const durationMs = Math.round((stoppedAt || performance.now()) - started);
      const blob = new Blob(chunks, { type });
      if (type !== "video/webm") {
        resolve({ blob, type, durationMs });
        return;
      }
      blob
        .arrayBuffer()
        .then((buffer) => {
          const fixed = withWebmDuration(new Uint8Array(buffer), durationMs);
          resolve({ blob: new Blob([fixed.buffer as ArrayBuffer], { type }), type, durationMs });
        })
        .catch(() => resolve({ blob, type, durationMs }));
    });

    // The first frame is on the canvas before the recorder starts.
    scene.render(0);
    recorder.start(1000);
    started = performance.now();

    const tick = (now: number) => {
      const t = (now - started) / 1000;
      if (t >= lengthS) {
        scene.render(lengthS);
        onProgress(lengthS);
        // Hold the last frame for one more frame, so the recorder takes it, then stop.
        frame = requestAnimationFrame(() => {
          stoppedAt = performance.now();
          if (recorder.state !== "inactive") recorder.stop();
        });
        return;
      }
      scene.render(Math.max(0, t));
      onProgress(Math.max(0, t));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  });
}

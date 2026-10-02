"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DepthClient, type DepthMap } from "@/lib/depth/client";
import { depthFailureCopy, failureKindOf } from "@/lib/depth/failure";
import { fitWithin, type DepthDevice } from "@/lib/depth/model";
import type { MotionAdPhoto } from "@/lib/motion/photos";

// The photo a motion ad is made from and the depth found in it (docs/SCREENS.md §9, the
// source pane and its states): the student uploads a photo, which stays in this browser,
// or picks one of the project's stored photos. The photo is decoded, the depth worker
// downloads the model the first time (its size and progress shown), measures the photo,
// and the scene gets both. A newer photo cancels any that is still waiting; a download under
// way carries on for it.
//
// The depth client starts its worker for each photo and ends it once the depth is found,
// freeing the model's memory; the browser cache keeps the model's files for next time.

/** The photo's longest side as drawn in the video: 2048px stays sharp at 720 x 1280 with room for the moves. */
const PHOTO_MAX = 2048;

export interface ChosenPhoto {
  /** Changes with every photo chosen, even the same one again. */
  key: number;
  /** Where the tile shows it from: an object URL for an upload, the stored file's address otherwise. */
  url: string;
  /** Its alt text: the project photo's alt text or title, or "Your photo" for an upload. */
  name: string;
  /** The project photo it is, or null for an upload. */
  projectPhotoId: string | null;
}

export type SourceStatus =
  | { phase: "none" }
  /** Starting the depth worker. */
  | { phase: "reading" }
  /** Getting the model: from the network the first time, from the browser cache after. */
  | { phase: "model"; device: DepthDevice; bytes: number; loaded: number; cached: boolean }
  | { phase: "compute" }
  | { phase: "ready" }
  /** The depth could not be found: why, in a sentence, and whether trying again can help. */
  | { phase: "error"; message: string; canRetry: boolean };

/** What the scene draws: the photo and its depth. Owned here; the photo is closed when replaced. */
export interface AdSource {
  key: number;
  photo: ImageBitmap;
  depth: DepthMap;
}

const OPEN_FAILED = "That photo could not be opened. Choose a JPEG, PNG or WebP photo.";

/** What the tile and screen readers call an uploaded photo (its file name says nothing useful). */
const UPLOAD_NAME = "Your photo";

function failed(error: unknown): SourceStatus {
  return { phase: "error", ...depthFailureCopy(failureKindOf(error)) };
}

async function openPhoto(blob: Blob): Promise<ImageBitmap> {
  // Turned upright by its EXIF orientation, as phones save them.
  const full = await createImageBitmap(blob);
  const { width, height } = fitWithin(full.width, full.height, PHOTO_MAX);
  if (width === full.width && height === full.height) return full;
  try {
    return await createImageBitmap(full, { resizeWidth: width, resizeHeight: height, resizeQuality: "high" });
  } finally {
    full.close();
  }
}

export function useAdSource() {
  const [photo, setPhoto] = useState<ChosenPhoto | null>(null);
  const [status, setStatus] = useState<SourceStatus>({ phase: "none" });
  const [source, setSource] = useState<AdSource | null>(null);
  // A file that could not be opened: said in the source pane, while the photo before it stays.
  const [problem, setProblem] = useState<string | null>(null);
  const client = useRef<DepthClient | null>(null);
  // The latest request: answers to an older one are dropped.
  const latest = useRef(0);
  // The chosen photo's file, kept for "Try again".
  const blobRef = useRef<Blob | null>(null);
  // Cancels the request for the photo before, when a newer one is measured.
  const inFlight = useRef<AbortController | null>(null);

  useEffect(() => {
    const depth = new DepthClient();
    client.current = depth;
    return () => {
      depth.dispose();
      client.current = null;
    };
  }, []);

  // Release an uploaded photo's object URL when it is replaced and when the tool goes.
  useEffect(() => {
    if (!photo || photo.projectPhotoId !== null) return;
    return () => URL.revokeObjectURL(photo.url);
  }, [photo]);

  // Close a source's photo once it is replaced (the scene has drawn it by then) and when the tool goes.
  useEffect(() => {
    if (!source) return;
    return () => source.photo.close();
  }, [source]);

  /** Finds the depth of an opened photo and hands both to the scene. */
  const measure = useCallback(async (key: number, bitmap: ImageBitmap) => {
    if (!client.current) {
      bitmap.close();
      return;
    }
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    setStatus({ phase: "reading" });
    try {
      const depth = await client.current.estimate(
        bitmap,
        (news) => {
          if (latest.current === key) setStatus(news);
        },
        controller.signal,
      );
      if (latest.current !== key) {
        bitmap.close();
        return;
      }
      setSource({ key, photo: bitmap, depth });
      setStatus({ phase: "ready" });
    } catch (error) {
      bitmap.close();
      if (!controller.signal.aborted && latest.current === key) setStatus(failed(error));
    } finally {
      if (inFlight.current === controller) inFlight.current = null;
    }
  }, []);

  /** Opens a photo; only one that opens replaces the photo there was. */
  const take = useCallback(
    async (key: number, blob: Blob, chosen: () => ChosenPhoto) => {
      let bitmap: ImageBitmap;
      try {
        bitmap = await openPhoto(blob);
      } catch {
        if (latest.current === key) setProblem(OPEN_FAILED);
        return;
      }
      if (latest.current !== key) {
        bitmap.close();
        return;
      }
      blobRef.current = blob;
      setPhoto(chosen());
      await measure(key, bitmap);
    },
    [measure],
  );

  /** An uploaded photo: it stays in this browser. */
  const chooseFile = useCallback(
    (file: File) => {
      const key = ++latest.current;
      setProblem(null);
      void take(key, file, () => ({ key, url: URL.createObjectURL(file), name: UPLOAD_NAME, projectPhotoId: null }));
    },
    [take],
  );

  /** One of the project's stored photos. */
  const chooseProjectPhoto = useCallback(
    async (stored: MotionAdPhoto) => {
      const key = ++latest.current;
      setProblem(null);
      let blob: Blob;
      try {
        const response = await fetch(stored.src);
        if (!response.ok) throw new Error(String(response.status));
        blob = await response.blob();
      } catch {
        if (latest.current === key) setProblem(OPEN_FAILED);
        return;
      }
      if (latest.current !== key) return;
      await take(key, blob, () => ({ key, url: stored.src, name: stored.label, projectPhotoId: stored.id }));
    },
    [take],
  );

  /** Measures the same photo again (after a dropped connection, say). */
  const retry = useCallback(async () => {
    const blob = blobRef.current;
    if (!blob) return;
    const key = ++latest.current;
    try {
      const bitmap = await openPhoto(blob);
      if (latest.current !== key) {
        bitmap.close();
        return;
      }
      await measure(key, bitmap);
    } catch (error) {
      if (latest.current === key) setStatus(failed(error));
    }
  }, [measure]);

  return { photo, status, source, problem, chooseFile, chooseProjectPhoto, retry };
}

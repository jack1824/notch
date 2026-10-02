"use client";

import { useEffect, useRef, useState } from "react";
import type { AdScene, SceneLook } from "./scene";
import type { AdSource } from "./useAdSource";

// The 3D scene for the tool's canvas: three.js and the scene module load only once there is
// a depth map to show, the scene is made once for the canvas and takes each new photo after
// that, and it is disposed (textures, geometry, WebGL context) when the canvas or the tool
// goes. A new canvas (the stage restarted after a lost context) gets a new scene.
//
// `lost` is true while the browser has taken the WebGL context away (a phone short of
// memory, say): nothing draws, and the tool says so until the browser gives it back or the
// student restarts the preview.

export function useAdScene(canvas: HTMLCanvasElement | null, source: AdSource | null, look: SceneLook) {
  const [scene, setScene] = useState<AdScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [lost, setLost] = useState(false);
  const sceneRef = useRef<AdScene | null>(null);
  // The source the scene is drawing, so a new one is passed on once.
  const applied = useRef<AdSource | null>(null);
  // The look to start with: read when the scene is made, which happens after a render.
  const lookRef = useRef(look);
  useEffect(() => {
    lookRef.current = look;
  });

  useEffect(() => {
    if (!canvas || !source) return;
    const existing = sceneRef.current;
    if (existing) {
      if (applied.current !== source) {
        existing.setSource({ photo: source.photo, depth: source.depth });
        applied.current = source;
      }
      return;
    }
    let cancelled = false;
    import("./scene").then(
      ({ AdScene: Scene }) => {
        if (cancelled || sceneRef.current) return;
        try {
          const created = new Scene(canvas, { photo: source.photo, depth: source.depth }, lookRef.current, setLost);
          sceneRef.current = created;
          applied.current = source;
          setFailed(false);
          setScene(created);
        } catch (error) {
          // No WebGL (switched off, or an old phone).
          console.error(error);
          setFailed(true);
        }
      },
      () => setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [canvas, source]);

  // Free the GPU when the canvas goes (with the tool, or for a fresh one), and stop offering
  // the disposed scene.
  useEffect(
    () => () => {
      sceneRef.current?.dispose();
      sceneRef.current = null;
      applied.current = null;
      setScene(null);
      setLost(false);
    },
    [canvas],
  );

  return { scene, failed, lost };
}

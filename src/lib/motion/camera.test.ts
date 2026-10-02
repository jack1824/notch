import { describe, expect, it } from "vitest";
import type { CameraMove } from "../types";
import {
  CAMERA_DISTANCE,
  cameraPose,
  coverNeeded,
  displacementFor,
  frameToPhoto,
  liftAlongRay,
  loopPhase,
  photoPlane,
  posterTime,
  viewOnPlane,
} from "./camera";

const MOVES: CameraMove[] = ["orbit", "push_in", "float", "drift"];

function close(a: number, b: number, digits = 6) {
  expect(a).toBeCloseTo(b, digits);
}

describe("loopPhase", () => {
  it("goes out to 1 halfway and back to 0", () => {
    close(loopPhase(0, 10), 0);
    close(loopPhase(5, 10), 1);
    close(loopPhase(10, 10), 0);
    close(loopPhase(2.5, 10), 0.5);
  });

  it("is still for a length of zero", () => {
    expect(loopPhase(3, 0)).toBe(0);
  });

  it("holds the end pose for the poster", () => {
    close(loopPhase(posterTime(6), 6), 1);
  });
});

describe("displacementFor", () => {
  it("scales with depth strength and clamps it", () => {
    expect(displacementFor(0)).toBe(0);
    close(displacementFor(60), 0.6);
    expect(displacementFor(100)).toBe(1);
    expect(displacementFor(140)).toBe(1);
    expect(displacementFor(-5)).toBe(0);
    expect(displacementFor(Number.NaN)).toBe(0);
  });
});

describe("liftAlongRay", () => {
  it("moves a point forward without moving it in the rest view", () => {
    const point = { x: 0.4, y: -0.7 };
    const lifted = liftAlongRay(point, 0.6);
    expect(lifted.z).toBe(0.6);
    // Projected by the rest camera, it lands where the unlifted point does.
    close(lifted.x / (CAMERA_DISTANCE - lifted.z), point.x / CAMERA_DISTANCE);
    close(lifted.y / (CAMERA_DISTANCE - lifted.z), point.y / CAMERA_DISTANCE);
  });

  it("leaves the wall where it is", () => {
    expect(liftAlongRay({ x: 0.3, y: 0.2 }, 0)).toEqual({ x: 0.3, y: 0.2, z: 0 });
  });
});

describe("cameraPose", () => {
  it.each(MOVES)("%s starts and ends at the same pose, so the video loops", (move) => {
    const first = cameraPose(move, 0, 10);
    const last = cameraPose(move, 10, 10);
    for (const key of ["position", "target", "up"] as const) {
      close(last[key].x, first[key].x);
      close(last[key].y, first[key].y);
      close(last[key].z, first[key].z);
    }
  });

  it.each(MOVES)("%s moves the camera", (move) => {
    const start = cameraPose(move, 0, 10);
    const middle = cameraPose(move, 5, 10);
    const moved = Math.hypot(
      middle.position.x - start.position.x,
      middle.position.y - start.position.y,
      middle.position.z - start.position.z,
    );
    expect(moved).toBeGreaterThan(0.05);
  });

  it("takes the same path at any length", () => {
    const short = cameraPose("orbit", 1.5, 6);
    const long = cameraPose("orbit", 3.75, 15);
    close(short.position.x, long.position.x);
    close(short.position.z, long.position.z);
  });

  it("orbits about the garment, keeping its distance", () => {
    const left = cameraPose("orbit", 0, 10);
    const right = cameraPose("orbit", 5, 10);
    expect(left.position.x).toBeLessThan(0);
    expect(right.position.x).toBeGreaterThan(0);
    const radius = (pose: typeof left) =>
      Math.hypot(pose.position.x - pose.target.x, pose.position.z - pose.target.z);
    close(radius(left), radius(right));
  });

  it("pushes in toward the photo", () => {
    expect(cameraPose("push_in", 0, 10).position.z).toBeCloseTo(CAMERA_DISTANCE, 6);
    expect(cameraPose("push_in", 5, 10).position.z).toBeLessThan(CAMERA_DISTANCE * 0.9);
  });

  it("drifts looking straight ahead", () => {
    const pose = cameraPose("drift", 2, 10);
    close(pose.target.x, pose.position.x);
    close(pose.target.y, pose.position.y);
  });

  it("rolls only while floating", () => {
    expect(cameraPose("float", 0, 10).up).toEqual({ x: 0, y: 1, z: 0 });
    expect(Math.abs(cameraPose("float", 5, 10).up.x)).toBeGreaterThan(0.01);
    expect(cameraPose("drift", 5, 10).up).toEqual({ x: 0, y: 1, z: 0 });
  });
});

describe("viewOnPlane", () => {
  it("shows the frame's 2 units of height at rest, at its aspect", () => {
    const view = viewOnPlane({ position: { x: 0, y: 0, z: CAMERA_DISTANCE }, target: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 } }, 9 / 16);
    close(view.minY, -1);
    close(view.maxY, 1);
    close(view.maxX, 9 / 16);
    close(view.minX, -9 / 16);
  });
});

describe("coverNeeded and photoPlane", () => {
  it.each(MOVES)("%s needs at least the still frame, and not much more", (move) => {
    const cover = coverNeeded(move, 9 / 16);
    expect(cover.halfHeight).toBeGreaterThanOrEqual(1 - 1e-9);
    expect(cover.halfWidth).toBeGreaterThanOrEqual(9 / 16 - 1e-9);
    // A move that needed far more would crop the photo hard.
    expect(cover.halfHeight).toBeLessThan(1.3);
  });

  it("covers every frame of the move, whatever the photo's shape and however far its edge is lifted", () => {
    for (const move of MOVES) {
      for (const aspect of [9 / 16, 1]) {
        for (const strength of [0, 60, 100]) {
          const lift = displacementFor(strength);
          for (const photoAspect of [3 / 4, 1, 16 / 9, 9 / 16]) {
            const plane = photoPlane(coverNeeded(move, aspect, lift), photoAspect);
            close(plane.width / plane.height, photoAspect);
            for (let i = 0; i <= 50; i++) {
              const camera = cameraPose(move, i / 50, 1);
              // The edge at every depth it could be lifted to, drawn in toward the axis.
              for (const level of [0, 0.25, 0.5, 0.75, 1].map((share) => share * lift)) {
                const view = viewOnPlane(camera, aspect, level);
                const edge = liftAlongRay({ x: plane.width / 2, y: plane.height / 2 }, level);
                expect(view.maxX).toBeLessThanOrEqual(edge.x);
                expect(view.minX).toBeGreaterThanOrEqual(-edge.x);
                expect(view.maxY).toBeLessThanOrEqual(edge.y);
                expect(view.minY).toBeGreaterThanOrEqual(-edge.y);
              }
            }
          }
        }
      }
    }
  });

  it("crops a little more for a stronger depth, never much", () => {
    const flat = coverNeeded("orbit", 9 / 16, 0);
    const deep = coverNeeded("orbit", 9 / 16, displacementFor(100));
    expect(deep.halfWidth).toBeGreaterThanOrEqual(flat.halfWidth);
    expect(deep.halfHeight).toBeLessThan(flat.halfHeight * 1.3);
  });
});

describe("frameToPhoto", () => {
  it("maps the frame's middle to the photo's middle and its corners inside the photo", () => {
    const plane = photoPlane(coverNeeded("orbit", 9 / 16), 3 / 4);
    expect(frameToPhoto({ x: 0.5, y: 0.5 }, 9 / 16, plane)).toEqual({ x: 0.5, y: 0.5 });
    const corner = frameToPhoto({ x: 0, y: 1 }, 9 / 16, plane);
    expect(corner.x).toBeGreaterThan(0);
    expect(corner.x).toBeLessThan(0.5);
    expect(corner.y).toBeGreaterThan(0.5);
    expect(corner.y).toBeLessThan(1);
  });
});

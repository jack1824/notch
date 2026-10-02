import { mkdtemp, rm, utimes, writeFile, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withFileLock } from "./lock";

let dir: string;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "notch-lock-"));
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("withFileLock", () => {
  it("runs holders one at a time and releases the lock", async () => {
    const lock = path.join(dir, "a.lock");
    const order: string[] = [];
    const hold = (name: string) =>
      withFileLock(lock, async () => {
        order.push(`${name} in`);
        await new Promise((resolve) => setTimeout(resolve, 40));
        order.push(`${name} out`);
      });
    await Promise.all([hold("first"), hold("second")]);
    // Either may win the race; what matters is that they never overlap.
    expect(order).toHaveLength(4);
    expect(order[0].split(" ")[0]).toBe(order[1].split(" ")[0]);
    expect(order[2].split(" ")[0]).toBe(order[3].split(" ")[0]);
    expect(order.map((step) => step.split(" ")[1])).toEqual(["in", "out", "in", "out"]);
    await expect(access(lock)).rejects.toThrow();
  });

  it("takes over a lock left behind by a process that died", async () => {
    const lock = path.join(dir, "b.lock");
    await writeFile(lock, "12345");
    const old = new Date(Date.now() - 60_000);
    await utimes(lock, old, old);
    await expect(withFileLock(lock, async () => "ran")).resolves.toBe("ran");
  });

  it("releases the lock when the work throws", async () => {
    const lock = path.join(dir, "c.lock");
    await expect(withFileLock(lock, async () => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    await expect(withFileLock(lock, async () => "again")).resolves.toBe("again");
  });
});

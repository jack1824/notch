import { mkdir, open, stat, unlink } from "node:fs/promises";
import path from "node:path";

// A lock file beside the store, so two dev servers on the same .data (one per student, side
// by side) never overwrite each other's changes: a write holds it from reading the tables to
// renaming the new file into place. Within one server the write queue already orders writes;
// this orders them across processes. A lock older than STALE_MS (a process that died holding
// it) is taken over.

const STALE_MS = 30_000;
const WAIT_MS = 15_000;
const RETRY_MS = 25;

export class StoreBusyError extends Error {
  constructor() {
    super("The store is busy. Try again.");
    this.name = "StoreBusyError";
  }
}

export async function withFileLock<T>(lockPath: string, run: () => Promise<T>): Promise<T> {
  await mkdir(path.dirname(lockPath), { recursive: true });
  const started = Date.now();
  for (;;) {
    try {
      const handle = await open(lockPath, "wx");
      await handle.writeFile(String(process.pid));
      await handle.close();
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      try {
        const { mtimeMs } = await stat(lockPath);
        if (Date.now() - mtimeMs > STALE_MS) {
          await unlink(lockPath).catch(() => undefined);
          continue;
        }
      } catch {
        // Released between the open and the stat: try again at once.
        continue;
      }
      if (Date.now() - started > WAIT_MS) throw new StoreBusyError();
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
  }
  try {
    return await run();
  } finally {
    await unlink(lockPath).catch(() => undefined);
  }
}

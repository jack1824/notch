import os from "node:os";
import path from "node:path";

// Where the local store and research cache live: NOTCH_DATA_DIR, else .data beside the app. On
// Vercel the app's folder is read only and only the temporary folder can be written, so there it
// defaults to {tmp}/notch-data: each server instance starts from the seed and keeps edits only
// until Vercel recycles it (the demo deploy; real data moves to Supabase in M4).

/** A Vercel deployment (production or preview). `vercel env pull` writes VERCEL=1 with VERCEL_ENV=development into .env.local, which must not move a local store. */
function onVercelDeployment(): boolean {
  return Boolean(process.env.VERCEL) && process.env.VERCEL_ENV !== "development";
}
export function dataDir(): string {
  if (process.env.NOTCH_DATA_DIR) return path.resolve(process.env.NOTCH_DATA_DIR);
  if (onVercelDeployment()) return path.join(os.tmpdir(), "notch-data");
  return path.join(process.cwd(), ".data");
}

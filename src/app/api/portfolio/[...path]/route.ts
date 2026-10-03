import { readFile } from "node:fs/promises";
import path from "node:path";
import { portfolioFileNames } from "@/lib/data/public";
import { IMAGE_TYPES } from "@/lib/files";
import { copyToPortfolio, portfolioFilePath, readTables } from "@/lib/store/db";

// A published project's pictures (round 3, M6): /api/portfolio/{owner_id}/{project_id}/{file}
// serves .data/portfolio/... only while the project is published and the picture is on its
// page, checked against the tables on every request (they are cached by the file's time), so
// an unpublished page or a removed picture is a 404 at once. A copy that is missing (a picture
// added after publishing) is made on the first request. M4: the Supabase `portfolio` bucket.

const IMAGES = Object.fromEntries(Object.entries(IMAGE_TYPES).map(([type, extension]) => [extension, type]));

const HEADERS = { "Cache-Control": "public, max-age=60", "X-Content-Type-Options": "nosniff" };

function notFound(): Response {
  return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
}

export async function GET(_request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path: parts } = await ctx.params;
  if (parts.length !== 3) return notFound();
  const [ownerId, projectId, file] = parts;
  const type = IMAGES[path.extname(file).slice(1).toLowerCase()];
  if (!type) return notFound();
  let target: string;
  try {
    target = portfolioFilePath(ownerId, projectId, file);
  } catch {
    return notFound();
  }
  const t = await readTables();
  const project = t.projects.find((candidate) => candidate.id === projectId && candidate.owner_id === ownerId);
  if (!project || project.published_at === null) return notFound();
  const storagePath = portfolioFileNames(t, project).get(file);
  if (!storagePath) return notFound();

  let bytes: Buffer;
  try {
    bytes = await readFile(target);
  } catch {
    try {
      await copyToPortfolio(storagePath, ownerId, projectId);
      bytes = await readFile(target);
    } catch {
      return notFound();
    }
  }
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": type, ...HEADERS } });
}

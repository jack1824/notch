import * as z from "zod";
import { fromOwnPage } from "@/lib/analytics/guard";
import { MAX_TOOL_OUTPUT_BYTES } from "@/lib/files";
import { storeImageItem } from "@/lib/store/student";

// POST /api/items/tool-output: a tool's picture saved to the Swatchbook (and a project's stage)
// when it is larger than a server action takes (16 MB): a repeat tile at print size, a
// recolored print. Up to MAX_TOOL_OUTPUT_BYTES (50 MB), PNG, JPEG or WebP by its bytes. From
// the Studio's own pages only. Multipart: `file`, and `meta` (JSON: title, projectId, stage,
// width, height, palette). Answers the saved item, or an error sentence.

const Meta = z.object({
  title: z.string().max(200).nullable().optional(),
  projectId: z.string().min(1).max(64).optional(),
  stage: z.string().regex(/^[a-z0-9_]{1,40}$/).nullable().optional(),
  width: z.number().positive().finite().optional(),
  height: z.number().positive().finite().optional(),
  palette: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).max(10).optional(),
});

function answer(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request): Promise<Response> {
  if (!fromOwnPage(request)) return answer({ ok: false, error: "Notch saves files from its own pages only." }, 403);
  if (Number(request.headers.get("content-length") ?? "0") > MAX_TOOL_OUTPUT_BYTES + 1024 * 1024) {
    return answer({ ok: false, error: "That file is over 50 MB. Save it smaller." }, 413);
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return answer({ ok: false, error: "Save the file again." }, 400);
  }
  const file = form.get("file");
  const rawMeta = form.get("meta");
  if (!(file instanceof File) || typeof rawMeta !== "string" || rawMeta.length > 8000) {
    return answer({ ok: false, error: "Save the file again." }, 400);
  }
  let meta: z.infer<typeof Meta>;
  try {
    const parsed = Meta.safeParse(JSON.parse(rawMeta));
    if (!parsed.success) return answer({ ok: false, error: "Something in that file was not valid." }, 400);
    meta = parsed.data;
  } catch {
    return answer({ ok: false, error: "Something in that file was not valid." }, 400);
  }
  const result = await storeImageItem({
    bytes: new Uint8Array(await file.arrayBuffer()),
    source: "upload",
    title: meta.title ?? null,
    projectId: meta.projectId,
    stage: meta.stage ?? null,
    width: meta.width,
    height: meta.height,
    palette: meta.palette,
    toolOutput: true,
  });
  return answer(result, result.ok ? 200 : 422);
}

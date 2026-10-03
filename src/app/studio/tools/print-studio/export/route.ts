import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { fileHref, MAX_EXPORT_BYTES } from "@/lib/files";
import { isPresetId } from "@/lib/print/presets";
import type { PreflightCheck } from "@/lib/preflight/types";
import { storePrintExport } from "@/lib/store/student";

// Saves a Print Studio export and its print_exports row (docs/SCREENS.md §26,
// docs/DATA_MODEL.md "print_exports"). The file is made in the browser (a real-size PNG or
// TIFF of a fabric sample, a PDF of a paper sheet) and posted here, because a 300 DPI TIFF of
// a 28 cm tile is about 33 MB and server actions stop at 16 MB (next.config.ts). The store
// takes PNG, JPEG, WebP, PDF or TIFF up to 50 MB, checked by the bytes, and refuses an export
// whose print check has an error (storePrintExport, recordPrintExport).
//
// Route handlers get none of the origin checks server actions have, and until M4 there is no
// sign-in, so a post another site's page made is refused (the share route's rule: Fetch
// Metadata, else Origin).
//
// POST /studio/tools/print-studio/export, multipart: `file`, and `meta` (JSON: projectId,
// preset, sourceItemId, preflight). Answers an ActionResult as JSON.

const Check = z
  .object({
    id: z.string().max(40),
    status: z.enum(["pass", "info", "warning", "error"]),
    title: z.string().max(200),
    message: z.string().max(1000),
    detail: z.record(z.string(), z.unknown()),
  })
  .loose();

const Meta = z.object({
  projectId: z.string().min(1).max(64).nullable(),
  preset: z.string().refine(isPresetId),
  /** What it was made from: a picture (sourceItemId), or the project's PDF or tech pack PDF. */
  sourceKind: z.enum(["item", "project_pdf", "tech_pack_pdf"]).default("item"),
  sourceItemId: z.string().min(1).max(64).nullable(),
  preflight: z.array(Check).min(1).max(40),
});

/** The answer's value (StoredPrintExport in src/components/studio/toolkit/print/export-client.ts). */
interface SavedPrintExport {
  id: string;
  /** Where the stored file downloads from. */
  href: string;
}

function answer(result: ActionResult<SavedPrintExport>, status = 200): Response {
  return Response.json(result, { status, headers: { "Cache-Control": "no-store" } });
}

function hostsOf(request: Request): string[] {
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = request.headers.get("host") ?? new URL(request.url).host;
  return forwarded ? [forwarded, host] : [host];
}

/** A post another site's page made (see src/app/share-target/receive/route.ts). */
function fromAnotherSite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "cross-site" || site === "same-site";
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return !hostsOf(request).includes(new URL(origin).host);
  } catch {
    return true;
  }
}

export async function POST(request: Request): Promise<Response> {
  if (fromAnotherSite(request)) return answer({ ok: false, error: "Notch takes exports from its own pages only." }, 403);
  const length = Number(request.headers.get("content-length") ?? "0");
  // The file plus its print check; a body far past the limit is refused before it is read.
  if (length > MAX_EXPORT_BYTES + 1024 * 1024) {
    return answer({ ok: false, error: "That export is over 50 MB. Export it as a PNG, or at a lower DPI." }, 413);
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return answer({ ok: false, error: "Export the file again." }, 400);
  }
  const file = form.get("file");
  const rawMeta = form.get("meta");
  if (!(file instanceof File) || typeof rawMeta !== "string" || rawMeta.length > 64_000) {
    return answer({ ok: false, error: "Export the file again." }, 400);
  }
  let meta: z.infer<typeof Meta>;
  try {
    const parsed = Meta.safeParse(JSON.parse(rawMeta));
    if (!parsed.success) return answer({ ok: false, error: "Something in that export was not valid." }, 400);
    meta = parsed.data;
  } catch {
    return answer({ ok: false, error: "Something in that export was not valid." }, 400);
  }
  if (file.size > MAX_EXPORT_BYTES) {
    return answer({ ok: false, error: "That export is over 50 MB. Export it as a PNG, or at a lower DPI." }, 413);
  }
  const result = await storePrintExport({
    bytes: new Uint8Array(await file.arrayBuffer()),
    projectId: meta.projectId,
    preset: meta.preset as Parameters<typeof storePrintExport>[0]["preset"],
    sourceKind: meta.sourceKind,
    sourceItemId: meta.sourceItemId,
    preflight: meta.preflight as PreflightCheck[],
  });
  if (!result.ok) return answer(result, 422);
  return answer({ ok: true, value: { id: result.value.id, href: fileHref(result.value.storagePath) ?? "" } });
}

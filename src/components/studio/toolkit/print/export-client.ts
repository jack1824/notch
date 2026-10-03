import type { ActionResult } from "@/app/studio/actions";
import type { PreflightCheck } from "@/lib/preflight";
import type { PresetId } from "@/lib/print";
import { SAVE_FAILED } from "@/lib/saving";

// Sends a Print Studio export to the store (src/app/studio/tools/print-studio/export/route.ts):
// the file and its print check, recorded as a print_exports row. A route rather than a server
// action, because a TIFF of a tile can pass the actions' 16 MB limit. A request that never
// arrives answers like a failed save, so every caller has one path to a toast.

export const PRINT_EXPORT_ROUTE = "/studio/tools/print-studio/export";

export interface StoredPrintExport {
  id: string;
  /** Where the stored file downloads from. */
  href: string;
}

export async function storeExport(
  file: Blob,
  fileName: string,
  meta: {
    projectId: string | null;
    preset: PresetId;
    /** A picture's export names it; a project or tech pack PDF names its kind instead (sourceKind). */
    sourceItemId: string | null;
    sourceKind?: "item" | "project_pdf" | "tech_pack_pdf";
    preflight: PreflightCheck[];
  },
  /** Stops the upload when the student stops the export or leaves the page. */
  signal?: AbortSignal,
): Promise<ActionResult<StoredPrintExport>> {
  const form = new FormData();
  form.set("file", new File([file], fileName, { type: file.type || "application/octet-stream" }));
  form.set("meta", JSON.stringify(meta));
  try {
    const response = await fetch(PRINT_EXPORT_ROUTE, { method: "POST", body: form, signal });
    const answer = (await response.json()) as ActionResult<StoredPrintExport>;
    return answer && typeof answer === "object" && "ok" in answer ? answer : { ok: false, error: SAVE_FAILED };
  } catch {
    return { ok: false, error: SAVE_FAILED };
  }
}

"use client";

import { FileText, Send } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { recordPrintSend } from "@/app/studio/tools/print-studio/actions";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { prepareHandoff, type PrintPartner } from "@/lib/print";
import { settle } from "@/lib/saving";
import { cx } from "@/lib/cx";
import { DocumentError, DOCUMENT_PRESET, makeDocument, type DocumentKind } from "./documents";
import { storeExport } from "./export-client";
import { downloadBlob, fileSizeLabel } from "./raster-client";
import { SendSheet } from "./SendSheet";
import { NEW_DETAILS, paperDefaults, paperHandoffSpec, type HandoffDetails } from "./settings";

// "Whole documents" in Print Studio: the project's PDF (in its saved template) and its tech
// pack's PDF, made in the browser, kept as print exports with the project as their source
// (print_exports.source_kind "project_pdf" / "tech_pack_pdf", no picture) and downloaded; then
// "Send to a print partner" opens the same handoff as a single sheet, with the paper partner
// and the prefilled message, and records the send. A project without a tech pack says where
// to start one.

export interface ProjectDocumentsProps {
  projectId: string;
  hasTechPack: boolean;
  studentName: string;
  /** The paper partner chosen in the studio (or the first). */
  partner: PrintPartner | null;
  /** Another export is being made: these wait. */
  disabled?: boolean;
  className?: string;
}

const LABELS: Record<DocumentKind, { title: string; meta: string }> = {
  project_pdf: { title: "Project PDF", meta: "A4 landscape, one page per chapter, in the project's template" },
  tech_pack_pdf: { title: "Tech pack PDF", meta: "A4 landscape: flats, measurements and bill of materials" },
};

interface Made {
  kind: DocumentKind;
  name: string;
  exportId: string | null;
}

export function ProjectDocuments({ projectId, hasTechPack, studentName, partner, disabled = false, className }: ProjectDocumentsProps) {
  const { toast } = useToast();
  const [making, setMaking] = useState<DocumentKind | null>(null);
  const [made, setMade] = useState<Partial<Record<DocumentKind, Made>>>({});
  const [sending, setSending] = useState<DocumentKind | null>(null);
  const [details, setDetails] = useState<HandoffDetails>(NEW_DETAILS);
  // Whether the studio is still open: a PDF finished after it closed is not downloaded.
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  async function make(kind: DocumentKind): Promise<Made | null> {
    if (making || disabled) return null;
    setMaking(kind);
    try {
      const pdf = await makeDocument(kind, projectId);
      const stored = await storeExport(pdf.blob, pdf.fileName, {
        projectId,
        preset: DOCUMENT_PRESET[kind],
        sourceItemId: null,
        sourceKind: kind,
        preflight: pdf.checks,
      });
      if (!live.current) return null;
      downloadBlob(pdf.blob, pdf.fileName);
      const result: Made = { kind, name: pdf.fileName, exportId: stored.ok ? stored.value.id : null };
      setMade((current) => ({ ...current, [kind]: result }));
      const warning = pdf.checks.find((check) => check.status === "warning");
      toast(
        stored.ok
          ? { title: `Downloaded ${pdf.fileName}`, description: warning ? warning.message : `${fileSizeLabel(pdf.blob.size)}. Saved to your print exports.` }
          : { title: `Downloaded ${pdf.fileName}`, description: `${stored.error} Notch did not keep a copy, so a send will not be recorded.` },
      );
      return result;
    } catch (error) {
      if (live.current) toast({ title: error instanceof DocumentError ? error.message : "The PDF was not made. Try again." });
      return null;
    } finally {
      if (live.current) setMaking(null);
    }
  }

  function recordSend(kind: DocumentKind) {
    const exportId = made[kind]?.exportId;
    if (!exportId) return;
    void settle(recordPrintSend({ exportId, partnerId: partner?.id ?? null })).then((result) => {
      if (!result.ok) toast({ title: result.error });
    });
  }

  const kinds: DocumentKind[] = ["project_pdf", "tech_pack_pdf"];
  const sendKind = sending ?? "project_pdf";
  const preset = DOCUMENT_PRESET[sendKind];
  const bundle = prepareHandoff(paperHandoffSpec(preset, paperDefaults(preset), details, studentName), partner);

  return (
    <section aria-labelledby="whole-documents" className={cx("flex flex-col gap-2", className)}>
      <h2 id="whole-documents" className="text-14 font-semibold">
        Whole documents
      </h2>
      <ul className="flex flex-col">
        {kinds.map((kind) => {
          const done = made[kind];
          const off = kind === "tech_pack_pdf" && !hasTechPack;
          return (
            <li key={kind} className="flex flex-col gap-1.5 border-t border-line py-2.5">
              <span className="flex items-start gap-2">
                <FileText size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0 text-ink-2" />
                <span className="flex min-w-0 flex-col">
                  <span className="text-14">{LABELS[kind].title}</span>
                  <span className="text-12 text-ink-2">{LABELS[kind].meta}</span>
                </span>
              </span>
              {off ? (
                <Link
                  href={`/studio/tools/tech-pack/${encodeURIComponent(projectId)}`}
                  className="touch-target self-start text-13 font-semibold text-accent underline-offset-2 hover:underline"
                >
                  Start the tech pack first
                </Link>
              ) : (
                <span className="flex flex-wrap gap-2">
                  <Button
                    variant="quiet"
                    size="sm"
                    aria-disabled={making !== null || disabled || undefined}
                    onClick={() => void make(kind)}
                  >
                    {making === kind ? "Making the PDF" : done ? "Download again" : "Download PDF"}
                  </Button>
                  <Button
                    variant="quiet"
                    size="sm"
                    icon={Send}
                    aria-disabled={making !== null || undefined}
                    onClick={() => setSending(kind)}
                  >
                    Send
                  </Button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <SendSheet
        open={sending !== null}
        onOpenChange={(open) => (open ? null : setSending(null))}
        medium="paper"
        partnerName={bundle.partnerName}
        details={details}
        onDetails={setDetails}
        bundle={bundle}
        blocked={null}
        file={made[sendKind] ?? null}
        making={making === sendKind}
        onMakeFile={() => void make(sendKind)}
        onSent={() => recordSend(sendKind)}
      />
    </section>
  );
}

"use client";

import { Copy, Download, Mail, MessageCircle } from "lucide-react";
import { useId, useState, type MouseEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { cx } from "@/lib/cx";
import type { HandoffBundle } from "@/lib/print";
import { NumberField } from "../repeat/NumberField";
import { ProblemNote } from "./ProblemNote";
import type { HandoffDetails } from "./settings";

// "Send to a print partner" (docs/SCREENS.md §26; docs/BRANCH_AI_PLAN.md §6.3: a share link
// plus a WhatsApp or email message with the specs prefilled; no ordering or payment in the
// app). Two steps: the print file first (made, saved as a print export and downloaded, so it
// can be attached), then the message, opened in WhatsApp or the mail app with the specs from
// the settings. The student fills in what Notch cannot know (the fabric, the length, the
// copies, the paper); a bracket left in the message is pointed out before it goes. Each send
// is recorded with the partner (a placeholder partner is recorded as none). Until the file is
// made the two send links say so and open nothing: the message names an attached file, and a
// send is recorded against the print export that file made.
//
// The local store's files are not reachable from a print shop's phone, so the message says
// the file is attached rather than linking it; links come with hosted storage (M4).

export interface SendSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  medium: "fabric" | "paper";
  partnerName: string;
  details: HandoffDetails;
  onDetails: (details: HandoffDetails) => void;
  bundle: HandoffBundle;
  /** Why the file cannot be made (errors in the print check), or null. */
  blocked: string | null;
  /** The file made for these settings, or null. */
  file: { name: string } | null;
  making: boolean;
  onMakeFile: () => void;
  onSent: (channel: "whatsapp" | "email") => void;
}

export function SendSheet({
  open,
  onOpenChange,
  medium,
  partnerName,
  details,
  onDetails,
  bundle,
  blocked,
  file,
  making,
  onMakeFile,
  onSent,
}: SendSheetProps) {
  const [copied, setCopied] = useState(false);
  const stepOneId = useId();
  const stepTwoId = useId();
  const waitingId = useId();
  const fileFirstId = useId();
  const set = (patch: Partial<HandoffDetails>) => onDetails({ ...details, ...patch });
  const ready = file !== null && !blocked;
  const left = bundle.placeholders.filter((placeholder) => placeholder !== partnerName);
  const describedBy = [ready ? null : fileFirstId, left.length > 0 ? waitingId : null].filter(Boolean).join(" ") || undefined;

  /** A send link before the file exists stays put; otherwise the send is recorded as it opens. */
  function send(event: MouseEvent<HTMLAnchorElement>, channel: "whatsapp" | "email") {
    if (!ready) {
      event.preventDefault();
      return;
    }
    onSent(channel);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(bundle.message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} size="md" title="Send to a print partner" description={`To ${partnerName}`}>
      <section aria-labelledby={stepOneId} className="flex flex-col gap-2.5">
        <h3 id={stepOneId} className="text-14 font-semibold">
          1. The print file
        </h3>
        {blocked ? (
          <ProblemNote>{blocked}</ProblemNote>
        ) : file ? (
          <p className="text-13 text-ink-2">
            Downloaded <span className="font-mono text-12 text-ink">{file.name}</span>. Attach it to the message.
          </p>
        ) : (
          <p className="text-13 text-ink-2">Make the file first: it downloads, and Notch keeps a copy with its print check.</p>
        )}
        {!file && !blocked ? (
          <Button
            variant="outline"
            size="md"
            icon={Download}
            aria-disabled={making || undefined}
            onClick={onMakeFile}
            className="self-start"
          >
            {making ? "Making the file" : "Make and download the file"}
          </Button>
        ) : null}
      </section>

      <section aria-labelledby={stepTwoId} className="flex flex-col gap-3 border-t border-line pt-4">
        <h3 id={stepTwoId} className="text-14 font-semibold">
          2. The message
        </h3>
        {medium === "fabric" ? (
          <div className="grid grid-cols-[minmax(0,1fr)_132px] gap-3">
            <Field label="Fabric">
              <TextInput
                value={details.fabric}
                maxLength={80}
                placeholder="cotton khadi"
                onChange={(event) => set({ fabric: event.target.value })}
              />
            </Field>
            <NumberField
              label="Length"
              unit="m"
              value={details.lengthM}
              min={0.1}
              max={100}
              step={0.5}
              onValue={(lengthM) => set({ lengthM })}
            />
          </div>
        ) : (
          <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-3">
            <NumberField
              label="Copies"
              unit=""
              value={details.copies}
              min={1}
              max={500}
              step={1}
              onValue={(copies) => set({ copies: Math.max(1, Math.round(copies)) })}
            />
            <Field label="Paper">
              <TextInput
                value={details.paper}
                maxLength={80}
                placeholder="250 gsm matte"
                onChange={(event) => set({ paper: event.target.value })}
              />
            </Field>
          </div>
        )}
        <p className="border border-line bg-card p-3 text-14 leading-[1.6] whitespace-pre-wrap">{bundle.message}</p>
        {left.length > 0 ? (
          <ProblemNote id={waitingId}>Fill in {left.join(" and ")} before you send, here or in the message.</ProblemNote>
        ) : null}
        {!ready ? (
          <p id={fileFirstId} className="text-13 text-ink-2">
            {blocked
              ? "The message opens once the print file is ready, so it can go with the file attached."
              : "Make the file in step 1 first: the message goes with it attached."}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            asChild
            variant="primary"
            size="md"
            icon={MessageCircle}
            aria-disabled={!ready || undefined}
            aria-describedby={describedBy}
          >
            <a href={bundle.whatsappUrl} target="_blank" rel="noopener noreferrer" onClick={(event) => send(event, "whatsapp")}>
              Open in WhatsApp
            </a>
          </Button>
          <Button
            asChild
            variant="outline"
            size="md"
            icon={Mail}
            aria-disabled={!ready || undefined}
            aria-describedby={describedBy}
          >
            <a href={bundle.emailUrl} onClick={(event) => send(event, "email")}>
              Open in email
            </a>
          </Button>
          <Button variant="quiet" size="md" icon={Copy} onClick={() => void copy()}>
            {copied ? "Copied" : "Copy message"}
          </Button>
        </div>
        <p aria-live="polite" className={cx("text-12 text-ink-2", !ready && "hidden")}>
          Notch records each send in your print exports. Nothing is ordered or paid here.
        </p>
      </section>
    </Sheet>
  );
}

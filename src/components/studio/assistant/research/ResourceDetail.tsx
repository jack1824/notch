"use client";

import { Copy, ExternalLink } from "lucide-react";
import { useState, type ReactNode } from "react";
import { researchSaveTargets } from "@/app/studio/research/actions";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { SaveToChoice } from "@/components/studio/SaveToChoice";
import { MAKER_NOT_RECORDED, makerLine } from "@/lib/research/credit";
import { ACCESS_LABELS, cardLabel, checkedLabel, saveLabel } from "@/lib/research/labels";
import type { Resource } from "@/lib/research/types";
import { ResourceImage } from "./ResourceImage";
import type { SaveState, SaveTarget } from "./useResourceSaves";

// A resource's full record (the research judge report §1.2): everything the card had no room
// for, all from the record. The credit line, ready to paste; the picture's licence and, apart
// from it, "Design © its maker"; access in plain words; for papers and books the citation in
// APA and Harvard with "Copy citation"; for craft-list rows the checked passage, the GI
// registry's facts as the registry gives them (the applicant's statement, never settled fact),
// "Sources differ" with the curators' note, and "How to credit this". Save goes to the place the
// drawer was opened from in one tap; "Save somewhere else" offers the Swatchbook only or another
// active project (the capture sheet's SaveToChoice; judge §1.4).

export interface ResourceDetailProps {
  resource: Resource | null;
  onOpenChange: (open: boolean) => void;
  saveState: SaveState | undefined;
  /** Saves to the drawer's own place, or to the target chosen under "Save somewhere else". */
  onSave: (resource: Resource, target?: SaveTarget) => void;
  /** "Save to Research and craft study" when the drawer has a stage. */
  stageLabel: string | null;
  /** The drawer's project, left out of "Save somewhere else" (it is the one-tap place). */
  projectId: string | null;
}

const SWATCHBOOK = "swatchbook";

/** "Save somewhere else": the Swatchbook only or another active project, then Save. */
function SaveElsewhere({ resource, projectId, onSave }: { resource: Resource; projectId: string | null; onSave: (resource: Resource, target: SaveTarget) => void }) {
  const [open, setOpen] = useState(false);
  const [projects, setProjects] = useState<{ id: string; title: string }[] | null>(null);
  const [choice, setChoice] = useState(SWATCHBOOK);
  const show = () => {
    setOpen(true);
    if (projects) return;
    void researchSaveTargets()
      .then((result) => setProjects(result.ok ? result.value.filter((project) => project.id !== projectId) : []))
      .catch(() => setProjects([]));
  };
  if (!open) {
    return (
      <button type="button" onClick={show} className="touch-target h-9 cursor-pointer self-start text-13 font-semibold text-indigo hover:text-indigo-hover hover:underline">
        Save somewhere else
      </button>
    );
  }
  const options = [{ value: SWATCHBOOK, label: "Swatchbook only" }, ...(projects ?? []).map((project) => ({ value: project.id, label: project.title }))];
  const chosen = projects?.find((project) => project.id === choice);
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      <SaveToChoice options={options} value={choice} onChange={setChoice} />
      {projects === null ? <p className="text-13 text-ink-2">Finding your projects</p> : null}
      <Button
        variant="outline"
        size="md"
        onClick={() => {
          onSave(resource, chosen ? { projectId: chosen.id, stage: null, label: chosen.title } : { projectId: null, stage: null, label: "your Swatchbook" });
          setOpen(false);
        }}
        className="max-w-full self-start"
      >
        <span className="truncate">{chosen ? `${saveLabel(resource)} to ${chosen.title}` : `${saveLabel(resource)} to Swatchbook only`}</span>
      </Button>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-t border-line py-2.5">
      <dt className="text-12 text-ink-2">{label}</dt>
      <dd className="text-14 leading-[1.5] break-words">{children}</dd>
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        });
      }}
      className="touch-target inline-flex h-9 cursor-pointer items-center gap-1.5 self-start text-13 font-semibold text-indigo hover:text-indigo-hover hover:underline"
    >
      <Copy size={14} strokeWidth={1.75} aria-hidden />
      {copied ? "Copied" : label}
    </button>
  );
}

export function ResourceDetail({ resource, onOpenChange, saveState, onSave, stageLabel, projectId }: ResourceDetailProps) {
  const extra = resource?.extra ?? null;
  return (
    <Sheet open={resource !== null} onOpenChange={onOpenChange} size="md" title={resource?.title ?? ""} description={resource ? `${cardLabel(resource)}, ${resource.sourceName}` : undefined}>
      {resource ? (
        <div className="flex flex-col gap-3">
          {resource.image ? <ResourceImage image={resource.image} alt={resource.title} use="display" className="max-h-[52dvh]" /> : null}
          <dl className="flex flex-col">
            {resource.kind === "object" || resource.kind === "image" || (resource.kind === "craft" && resource.makers.length > 0) ? (
              <Row label="Maker">
                <span className={resource.makers.length === 0 ? "text-chalk" : undefined}>{resource.makers.length > 0 ? makerLine(resource.makers) : MAKER_NOT_RECORDED}</span>
              </Row>
            ) : null}
            {resource.date || resource.place ? (
              <Row label="Date and place">
                <span className="font-mono text-13">{[resource.date, resource.place].filter(Boolean).join(", ")}</span>
              </Row>
            ) : null}
            {extra?.type === "object" && extra.accession ? (
              <Row label="Accession number">
                <span className="font-mono text-13">{extra.accession}</span>
              </Row>
            ) : null}
            {resource.techniques.length > 0 ? <Row label="Technique">{resource.techniques.join(", ")}</Row> : null}
            {extra?.type === "craft" ? (
              <>
                {extra.quote ? (
                  <Row label="The checked passage">
                    <span className="block border-l-2 border-line pl-3">{extra.quote}</span>
                  </Row>
                ) : (
                  <Row label="The checked passage">Its terms do not allow keeping the text: open the page to read it.</Row>
                )}
                {extra.gi ? (
                  <Row label="GI registry, as the registry gives it">
                    <span className="flex flex-col gap-0.5 font-mono text-12">
                      {Object.entries(extra.gi).map(([key, value]) => (
                        <span key={key}>
                          {key.replace(/_/g, " ")}: {value}
                        </span>
                      ))}
                    </span>
                    <span className="mt-1 block text-13 text-ink-2">The GI application is the applicant&apos;s statement, not settled fact.</span>
                  </Row>
                ) : null}
                {extra.conflictNote ? <Row label="Sources differ">{extra.conflictNote}</Row> : null}
                <Row label="How to credit this">{extra.howToCredit}</Row>
                {checkedLabel(extra.checkedOn) ? (
                  <Row label="Notch's craft list">
                    <span className="font-mono text-13">{checkedLabel(extra.checkedOn)}</span>
                    {extra.page ? <span className="text-13 text-ink-2">, {extra.page}</span> : null}
                  </Row>
                ) : null}
              </>
            ) : null}
            {extra?.type === "paper" || extra?.type === "book" ? (
              <>
                {extra.authors.length > 0 ? <Row label="Authors">{extra.authors.join(", ")}</Row> : null}
                {extra.type === "paper" && extra.venue ? <Row label="Published in">{extra.venue}</Row> : null}
                {extra.type === "book" && extra.publisher ? <Row label="Publisher">{extra.publisher}</Row> : null}
                {extra.type === "book" ? <Row label="Where to find it">{extra.availability}</Row> : null}
                <Row label="Citation, APA">
                  <span className="flex flex-col gap-1">
                    <span>{extra.cite.apa}</span>
                    <CopyButton text={extra.cite.apa} label="Copy citation" />
                  </span>
                </Row>
                <Row label="Citation, Harvard">
                  <span className="flex flex-col gap-1">
                    <span>{extra.cite.harvard}</span>
                    <CopyButton text={extra.cite.harvard} label="Copy citation" />
                  </span>
                </Row>
              </>
            ) : null}
            {resource.snippet && extra?.type !== "craft" ? <Row label={`In ${resource.sourceName}'s words`}>{resource.snippet}</Row> : null}
            <Row label="Credit line">
              <span className="flex flex-col gap-1">
                <span>{resource.creditLine}</span>
                <CopyButton text={resource.creditLine} label="Copy credit" />
              </span>
            </Row>
            <Row label="Licence">
              {resource.licence.url ? (
                <a href={resource.licence.url} target="_blank" rel="noopener noreferrer nofollow" className="text-indigo hover:underline">
                  {resource.licence.label}
                </a>
              ) : (
                resource.licence.label
              )}
              {resource.designNote ? <span className="mt-1 block text-13 text-ink-2">{resource.designNote}: the licence covers the photograph, never the design in it.</span> : null}
            </Row>
            <Row label="Access">{ACCESS_LABELS[resource.access]}</Row>
          </dl>
          <div className="flex flex-col gap-2 pt-1 sm:flex-row">
            {resource.kind !== "search_link" ? (
              <Button variant="primary" size="md" onClick={() => onSave(resource)} disabled={saveState === "saving" || saveState === "saved"} className="sm:flex-1">
                {saveState === "saved" ? "In your Swatchbook" : saveState === "saving" ? "Saving" : stageLabel ? `${saveLabel(resource)} to ${stageLabel}` : `${saveLabel(resource)} to Swatchbook`}
              </Button>
            ) : null}
            <Button asChild variant="outline" size="md" className="sm:flex-1">
              <a href={resource.pageUrl} target="_blank" rel="noopener noreferrer nofollow">
                Open on {resource.sourceName.length > 28 ? "its site" : resource.sourceName}
                <ExternalLink size={16} strokeWidth={1.75} aria-hidden />
              </a>
            </Button>
          </div>
          {resource.kind !== "search_link" && saveState !== "saving" ? <SaveElsewhere key={resource.id} resource={resource} projectId={projectId} onSave={onSave} /> : null}
        </div>
      ) : null}
    </Sheet>
  );
}

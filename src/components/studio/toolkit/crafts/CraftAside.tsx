"use client";

import { CircleDashed, ShieldCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { consentStatus, CONSENT_NOTE, isUnfilled, PLACEHOLDER, type CraftCheck, type CraftDoc } from "@/lib/crafts";
import { initialsOf } from "@/lib/initials";
import { CheckSummary, CraftCheckList } from "./CraftCheckList";
import { meaningsLine } from "./model";
import type { PictureOption } from "./PhotoSheet";
import { PictureTile } from "./PictureTile";

// The study's right column (CraftDoc.dc.html:54-68): the artisans with their consent, the
// motifs recorded with their meanings, and (not in the mockup) the portfolio check, so the
// student sees what is left before the study can go on the portfolio, with the switch that
// adds it there or takes it off (PortfolioToggle). Consent is ink-2 words with
// an icon, never green or amber (docs/DESIGN_SYSTEM.md); the checks take the status colors.

export interface CraftAsideProps {
  doc: CraftDoc;
  checks: readonly CraftCheck[];
  pictures: ReadonlyMap<string, PictureOption>;
  onArtisan: (index: number) => void;
  onAddArtisan: () => void;
  onMotifs: () => void;
  onCheck: (check: CraftCheck) => void;
  onPublicView: () => void;
  /** "Add to my portfolio page" and where the study stands. */
  portfolio: ReactNode;
  className?: string;
}

const PANEL = "flex flex-col gap-2.5 border border-line bg-card p-4";

export function CraftAside({
  doc,
  checks,
  pictures,
  onArtisan,
  onAddArtisan,
  onMotifs,
  onCheck,
  onPublicView,
  portfolio,
  className,
}: CraftAsideProps) {
  const meanings = meaningsLine(doc);
  return (
    <div className={cx("flex flex-col gap-3.5", className)}>
      <section aria-labelledby="craft-artisans-panel" className={PANEL}>
        <h2 id="craft-artisans-panel" className="text-16 font-semibold">
          Artisans
        </h2>
        {doc.artisans.length > 0 ? (
          <ul className="flex flex-col">
            {doc.artisans.map((artisan, index) => {
              const status = consentStatus(artisan);
              const named = !isUnfilled(artisan.name);
              const StatusIcon = artisan.consent ? ShieldCheck : CircleDashed;
              return (
                <li key={index} className="border-t border-line">
                  <button
                    type="button"
                    onClick={() => onArtisan(index)}
                    className="flex w-full cursor-pointer items-center gap-2.5 py-2 text-left transition-colors hover:bg-paper-2"
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-paper-2 text-12 font-semibold text-ink-2"
                    >
                      {named ? initialsOf(artisan.name) : String(index + 1)}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className={cx("truncate text-14 font-semibold", named ? "text-ink" : "text-ink-2")}>
                        {named ? artisan.name.trim() : PLACEHOLDER.artisanName}
                      </span>
                      {artisan.role.trim() ? (
                        <span className="truncate text-13 text-ink-2">{artisan.role.trim()}</span>
                      ) : null}
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-12 font-semibold text-ink-2">
                      <StatusIcon size={14} strokeWidth={1.75} aria-hidden />
                      {status.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="border-t border-line pt-2.5 text-14 text-ink-2">
            No artisans yet.{" "}
            <button
              type="button"
              onClick={onAddArtisan}
              className="touch-target cursor-pointer font-semibold text-indigo hover:text-indigo-hover"
            >
              Add an artisan
            </button>
          </p>
        )}
        <p className="text-13 leading-[1.45] text-ink-2">{CONSENT_NOTE}</p>
      </section>

      <section aria-labelledby="craft-motifs-panel" className={PANEL}>
        <h2 id="craft-motifs-panel" className="text-16 font-semibold">
          Motifs recorded
        </h2>
        {doc.motifs.length > 0 ? (
          <button
            type="button"
            onClick={onMotifs}
            aria-label={`Open the ${doc.motifs.length} motifs`}
            className="flex cursor-pointer flex-wrap gap-2"
          >
            {doc.motifs.slice(0, 8).map((motif, index) => {
              const picture = motif.item_id ? pictures.get(motif.item_id) : undefined;
              return picture ? (
                <PictureTile key={index} src={picture.src} color={picture.color} alt={null} className="size-16" />
              ) : (
                <span
                  key={index}
                  aria-hidden="true"
                  className="grid size-16 place-items-center border border-dashed border-chalk/60 font-mono text-12 text-chalk"
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
              );
            })}
          </button>
        ) : (
          <p className="text-14 text-ink-2">No motifs recorded yet.</p>
        )}
        {meanings.total > 0 ? (
          meanings.written === 0 ? (
            <p className="text-14">
              Meaning: <span className="text-ink-2">{PLACEHOLDER.meaning}</span>
            </p>
          ) : (
            <p className="text-14">
              Meanings written for {meanings.written} of {meanings.total} {meanings.total === 1 ? "motif" : "motifs"}
            </p>
          )
        ) : null}
        <Link
          href="/studio/tools/motif-tracer"
          className="touch-target self-start text-14 font-semibold text-indigo transition-colors hover:text-indigo-hover"
        >
          Trace a motif for your own work
        </Link>
      </section>

      <section aria-labelledby="craft-check-panel" className={PANEL}>
        <h2 id="craft-check-panel" className="text-16 font-semibold">
          Portfolio check
        </h2>
        <CheckSummary checks={checks} />
        <CraftCheckList checks={checks} onGo={onCheck} limit={5} />
        <div className="border-t border-line pt-2.5">{portfolio}</div>
        <button
          type="button"
          onClick={onPublicView}
          className="touch-target self-start cursor-pointer text-14 font-semibold text-indigo transition-colors hover:text-indigo-hover"
        >
          See what your portfolio would show
        </button>
      </section>
    </div>
  );
}

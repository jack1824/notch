"use client";

import Link from "next/link";
import { useId } from "react";
import { cx } from "@/lib/cx";
import { partnerMetaParts, type PrintPartner } from "@/lib/print";

// "Print partners in Chennai" and the message Notch prefills (PrintStudio.dc.html:79-86): the
// partners of the right kind as radio rows (the chosen one in an ink border; the indigo ring
// stays the focus ring), then the message as it will be sent. Until the pilot's
// partners are added these are the mockup's bracketed placeholders, never invented
// businesses (src/lib/print/partners.ts), headed "Print partners" with a note that none are
// listed in the student's city yet (and, without a city, a link to add it in Settings); the
// message keeps a bracket wherever the student still has something to fill in.

export interface PartnerPanelProps {
  partners: PrintPartner[];
  /** "Chennai" when they share a city. */
  city: string | null;
  /** Why only placeholders show, and whether to ask for the student's city. */
  note?: { text: string; askCity: boolean } | null;
  value: string | null;
  onChange: (partnerId: string) => void;
  message: string;
  className?: string;
}

export function PartnerPanel({ partners, city, note, value, onChange, message, className }: PartnerPanelProps) {
  const name = useId();
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={cx("flex flex-col gap-2", className)}>
      <h2 id={headingId} className="text-16 font-semibold">
        {city ? `Print partners in ${city}` : "Print partners"}
      </h2>
      <div role="radiogroup" aria-labelledby={headingId} className="flex flex-col gap-2">
        {partners.map((partner) => {
          const chosen = partner.id === value;
          return (
            <label
              key={partner.id}
              className={cx(
                "flex min-h-11 cursor-pointer items-center gap-2.5 bg-paper px-2.5 py-1.5 text-14",
                chosen ? "border-2 border-ink" : "border border-line hover:border-chalk",
              )}
            >
              <input
                type="radio"
                name={name}
                value={partner.id}
                checked={chosen}
                onChange={() => onChange(partner.id)}
                className="size-[18px] shrink-0 cursor-pointer accent-indigo"
              />
              <span className="flex min-w-0 flex-col">
                <span className="font-semibold">{partner.name}</span>
                <span className="text-13 whitespace-pre-wrap text-ink-2">{partnerMetaParts(partner).join("  |  ")}</span>
              </span>
            </label>
          );
        })}
      </div>
      {note ? (
        <p className="text-13 text-ink-2">
          {note.text}
          {note.askCity ? (
            <>
              {" "}
              <Link href="/studio/settings" className="text-ink underline underline-offset-2 hover:text-ink-2 touch-target">
                Add your city in Settings
              </Link>
              .
            </>
          ) : null}
        </p>
      ) : null}
      <p className="text-13 text-ink-2">Message we&rsquo;ll prefill for WhatsApp or email</p>
      {/* The mockup sets the message in mono; the design system keeps mono for data alone, as it
          does for the Assistant's log line, so the sentence reads in the body face. */}
      <p className="border border-line bg-paper p-2.5 text-13 leading-[1.6] whitespace-pre-wrap text-ink">{message}</p>
    </section>
  );
}

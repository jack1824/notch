import { Check, CircleX } from "lucide-react";
import Link from "next/link";
import { MetaLine } from "@/components/studio/MetaLine";
import { cx } from "@/lib/cx";
import type { CraftRowView } from "@/lib/data/crafts";
import { PictureTile } from "./PictureTile";

// A craft study on the list (no mockup; built like the Workbench's project rows): its first
// photo, or the project's color, the title the engine writes ("Dabu mud-resist printing,
// Bagru"), the project and who has given consent, the mono facts, and the portfolio check's
// summary in its status color with an icon, so the words carry it too.

export function CraftRow({ row }: { row: CraftRowView }) {
  const StatusIcon = row.ready ? Check : CircleX;
  return (
    <li>
      <Link
        href={row.href}
        className="flex items-start gap-4 border border-transparent p-2.5 transition-colors hover:border-line hover:bg-paper"
      >
        {row.photo ? (
          <PictureTile src={row.photo.src} color={row.photo.color} alt={null} className="size-14 shrink-0 sm:size-18" />
        ) : (
          <span
            aria-hidden="true"
            className="size-14 shrink-0 forced-color-adjust-none sm:size-18"
            style={{ backgroundColor: row.project.color }}
          />
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <span className="text-18 leading-[1.3] font-semibold text-ink">{row.title}</span>
            <span
              className={cx(
                "flex items-center gap-1.5 text-13 font-semibold",
                row.ready ? "text-success" : "text-error",
              )}
            >
              <StatusIcon size={14} strokeWidth={1.75} aria-hidden className="shrink-0" />
              {row.summary}
            </span>
          </span>
          <span className="text-14 leading-[1.3] whitespace-pre-wrap text-ink-2">
            {row.project.title}
            {"  |  "}
            {row.consentLine}
          </span>
          <MetaLine parts={row.meta} />
        </span>
      </Link>
    </li>
  );
}

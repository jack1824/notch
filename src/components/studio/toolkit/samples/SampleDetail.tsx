import { Button } from "@/components/ui/Button";
import { Tag } from "@/components/ui/Chip";
import { cx } from "@/lib/cx";
import type { SamplePhotoView } from "@/lib/data/samples";
import type { SpecRow } from "@/lib/samples";
import { SamplePhoto } from "./SamplePhoto";

// The sample's details (SampleLog.dc.html:55-71): its photo, its title, the project and stage
// it belongs to, the mono spec rows (fibre, yarn count, GSM, mordant, dye and each recipe
// step, sampleSpecRows in src/lib/samples), the wash test, then what the mockup leaves out:
// notes, tags, the other photos, when it was logged, and "Edit sample". The mockup's three
// wash-test chips need a photo per wash, which the record does not keep yet, so the result is
// the student's sentence.

export interface SampleDetailProps {
  title: string;
  /** "Monsoon, reworked in khadi  |  Sampling stage". */
  context: string;
  specs: readonly SpecRow[];
  photos: readonly SamplePhotoView[];
  washTest: string | null;
  notes: string | null;
  tags: readonly string[];
  /** When it was logged: "Aug 28, 2026" (the date only; empty when unknown). */
  loggedOn: string;
  /** False in the phone sheet, whose own title names the sample. */
  showHeading?: boolean;
  onEdit: () => void;
  onDelete: () => void;
  className?: string;
}

export function SampleDetail({
  title,
  context,
  specs,
  photos,
  washTest,
  notes,
  tags,
  loggedOn,
  showHeading = true,
  onEdit,
  onDelete,
  className,
}: SampleDetailProps) {
  const [first, ...more] = photos;
  return (
    <div className={cx("flex flex-col gap-2.5", className)}>
      <SamplePhoto photo={first ?? null} alt={first?.alt ?? ""} className="h-40 shrink-0" />
      {more.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="More photos">
          {more.map((photo) => (
            <li key={photo.id}>
              <SamplePhoto photo={photo} alt={photo.alt ?? ""} className="size-12" />
            </li>
          ))}
        </ul>
      ) : null}
      {showHeading ? <h2 className="pt-1 font-serif text-28 leading-[1.05]">{title}</h2> : null}
      <span className="text-13 whitespace-pre-wrap text-ink-2">{context}</span>

      {specs.length > 0 ? (
        <dl className="flex flex-col font-mono">
          {specs.map((row) => (
            <div key={row.key} className="flex justify-between gap-4 border-t border-line-soft py-2 text-14">
              <dt className="shrink-0 text-ink-2">{row.label}</dt>
              <dd className="min-w-0 text-right text-ink">{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="border-t border-line-soft pt-2 text-13 text-ink-2">No fibre, dye or recipe written yet.</p>
      )}

      {washTest ? (
        <div className="flex flex-col gap-1.5 pt-1">
          <h3 className="text-14 font-semibold">Wash test</h3>
          <p className="text-13 leading-[1.45] whitespace-pre-line text-ink-2">{washTest}</p>
        </div>
      ) : null}
      {notes ? (
        <div className="flex flex-col gap-1.5 pt-1">
          <h3 className="text-14 font-semibold">Notes</h3>
          <p className="text-13 leading-[1.45] whitespace-pre-line text-ink-2">{notes}</p>
        </div>
      ) : null}
      {tags.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5 pt-1" aria-label="Tags">
          {tags.map((tag) => (
            <li key={tag}>
              <Tag>{tag}</Tag>
            </li>
          ))}
        </ul>
      ) : null}
      {loggedOn ? (
        <p className="pt-1 text-12 text-ink-2">
          Logged <span className="font-mono">{loggedOn}</span>
        </p>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-2">
        <Button variant="outline" size="md" onClick={onEdit}>
          Edit sample
        </Button>
        <button
          type="button"
          onClick={onDelete}
          className="touch-target cursor-pointer text-13 text-ink-2 underline decoration-line underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
        >
          Delete sample
        </button>
      </div>
    </div>
  );
}

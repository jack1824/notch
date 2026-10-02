import { cx } from "@/lib/cx";
import { META_SEPARATOR } from "@/lib/samples";

/** The mockups' "  |  " with its spaces kept. */
const SEPARATOR = META_SEPARATOR.replace(/ /g, "\u00A0");
import type { SamplePhotoView } from "@/lib/data/samples";
import { SamplePhoto } from "./SamplePhoto";

// A sample in the grid (SampleLog.dc.html:45-52): its first photo, its title and a mono line of
// facts (technique, fibre, GSM and yarn count, sampleMeta in src/lib/samples). A toggle button:
// pressed is the sample open in the detail pane, drawn with the ink ring (the indigo ring is
// keyboard focus).

export interface SampleCardProps {
  id: string;
  title: string;
  /** The mono facts (sampleMeta): "Block print", "Cotton khadi", "110 GSM", "60s". */
  meta: readonly string[];
  photo: SamplePhotoView | null;
  selected: boolean;
  onSelect: () => void;
  className?: string;
}

export function SampleCard({ id, title, meta, photo, selected, onSelect, className }: SampleCardProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      data-sample={id}
      className={cx(
        "flex min-w-0 cursor-pointer flex-col border border-line bg-card text-left text-ink transition-colors",
        selected ? "ring-2 ring-ink ring-offset-2 ring-offset-paper" : "hover:border-chalk",
        className,
      )}
    >
      <SamplePhoto photo={photo} className="h-[120px] lg:h-[150px]" />
      <span className="flex flex-col gap-1 px-3 py-2.5">
        <span className="text-14 font-semibold">{title}</span>
        {/* Each fact stays whole on its line; the separators are the mockup's "  |  ". */}
        <span className="font-mono text-11 text-ink-2">
          {meta.map((part, i) => (
            <span key={part}>
              {/* Each fact keeps its separator after it, and a line breaks only there. */}
              <span className="whitespace-nowrap">
                {part}
                {i < meta.length - 1 ? <span aria-hidden="true">{SEPARATOR}</span> : null}
              </span>
              {i < meta.length - 1 ? (
                <>
                  <span className="sr-only">, </span>
                  <wbr />
                </>
              ) : null}
            </span>
          ))}
        </span>
      </span>
    </button>
  );
}

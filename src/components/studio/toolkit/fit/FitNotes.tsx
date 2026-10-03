import { cx } from "@/lib/cx";
import type { FittingView } from "@/lib/data/fit";

// The notes pane (FitLog.dc.html:71-83): the earlier fitting's issues, numbered on indigo pins
// (the mockup's yellow pins are ink or indigo: tape yellow is for measurement only), the later
// fitting's changes on an indigo rule, its own issues when it has some (the mockup has no
// place for them, but the issues just logged at the latest fitting must show somewhere), and
// its next steps. Each section can open its fitting's form. With one fitting, its own issues,
// changes and next steps.

export interface FitNotesProps {
  before: FittingView;
  /** The fitting compared with `before`, or null when the look has one. */
  after: FittingView | null;
  onEdit: (fittingId: string) => void;
  className?: string;
}

function EditLink({ fitting, onEdit }: { fitting: FittingView; onEdit: (id: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onEdit(fitting.id)}
      className="ml-auto cursor-pointer text-13 font-semibold text-indigo hover:underline touch-target"
    >
      {`Edit ${fitting.name.toLowerCase()}`}
    </button>
  );
}

function Issues({ issues }: { issues: string[] }) {
  return (
    <ol className="flex flex-col gap-2.5">
      {issues.map((issue, index) => (
        <li key={index} className="flex gap-2.5 text-14 leading-[1.45]">
          <span
            aria-hidden="true"
            className="grid size-6 shrink-0 place-items-center rounded-full bg-indigo font-mono text-12 font-medium text-on-indigo"
          >
            {index + 1}
          </span>
          <span className="pt-0.5">{issue}</span>
        </li>
      ))}
    </ol>
  );
}

function Changes({ fitting }: { fitting: FittingView }) {
  return fitting.changes.length > 0 ? (
    <ul className="flex flex-col gap-2.5">
      {fitting.changes.map((change, index) => (
        <li key={index} className="border-l-2 border-indigo pl-3 text-14 leading-[1.45]">
          {change}
        </li>
      ))}
    </ul>
  ) : (
    <p className="text-14 text-ink-2">{`No changes noted for ${fitting.name.toLowerCase()}.`}</p>
  );
}

export function FitNotes({ before, after, onEdit, className }: FitNotesProps) {
  const later = after ?? before;
  return (
    <aside aria-label="Fitting notes" className={cx("flex flex-col gap-3 bg-card p-5", className)}>
      <div className="flex items-baseline gap-2">
        <h2 className="text-16 font-semibold">{`${before.name} issues`}</h2>
        <EditLink fitting={before} onEdit={onEdit} />
      </div>
      {before.issues.length > 0 ? (
        <Issues issues={before.issues} />
      ) : (
        <p className="text-14 text-ink-2">{`No issues noted at ${before.name.toLowerCase()}.`}</p>
      )}

      <div className="mt-2.5 flex items-baseline gap-2 border-t border-line pt-3.5">
        <h2 className="text-16 font-semibold">{`Changes in ${later.name.toLowerCase()}`}</h2>
        {after ? <EditLink fitting={after} onEdit={onEdit} /> : null}
      </div>
      <Changes fitting={later} />

      {after && after.issues.length > 0 ? (
        <>
          <h2 className="mt-2.5 border-t border-line pt-3.5 text-16 font-semibold">{`${after.name} issues`}</h2>
          <Issues issues={after.issues} />
        </>
      ) : null}

      {later.nextSteps ? (
        <>
          <h2 className="mt-2.5 border-t border-line pt-3.5 text-16 font-semibold">{`Next steps after ${later.name.toLowerCase()}`}</h2>
          <p className="text-14 leading-[1.45] whitespace-pre-line">{later.nextSteps}</p>
        </>
      ) : null}

      <p className="mt-auto pt-4 text-13 leading-normal text-ink-2">
        The Assistant reads these fittings: the mock jury asks about them, and the tech pack check measures them
        against your pack.
      </p>
    </aside>
  );
}

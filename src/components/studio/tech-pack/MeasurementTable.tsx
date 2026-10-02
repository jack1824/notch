"use client";

import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { Measurement, TechPack } from "@/lib/types";
import { CellInput } from "./CellInput";
import { DecimalCell } from "./DecimalCell";
import {
  DEFAULT_GRADING_STEP,
  gradeGirths,
  isRemovableSize,
  MAX_CM,
  MAX_LENGTH,
  MAX_ROWS,
  MAX_TOLERANCE,
  newMeasurement,
  nextExtraSize,
  parseDecimal,
  sanitizeDecimal,
  withoutSize,
  withSize,
} from "./model";
import { RowRemoveButton } from "./RowRemoveButton";

// "Measurements, cm" (TechPack.dc.html:63-79): the editable grid of points of measure by
// size, with the tolerance, the sample size column in indigo-soft, the grading rule
// "+N per size on girth" that fills the girth rows from the sample size, and the controls to
// add points of measure and sizes. Mono throughout, as measurements are.
//
// When the sizes do not fit (a phone, or XL and XXL added), the table scrolls sideways under
// its point-of-measure column, which stays put with a rule on its right edge, and a fade on
// the right edge says there is more until the last column is in view. On phones that column
// is capped at 168px and a long name ends in an ellipsis until its cell is focused.

export type PackEdit = (recipe: (pack: TechPack) => TechPack) => void;

export interface MeasurementTableProps {
  pack: TechPack;
  onEdit: PackEdit;
  className?: string;
}

const HEAD = "whitespace-nowrap border-b border-ink px-2.5 py-2 font-sans text-13 font-semibold";

/** The point-of-measure column: it stays at the left edge while the sizes scroll. */
const STICKY = "sticky left-0 z-1 bg-card";

/**
 * Whether the table is wider than its scroller, and whether columns are still hidden past
 * its right edge. Observers only, no scroll listener: a ResizeObserver for the widths and an
 * IntersectionObserver on the last column's header for the scroll position.
 */
function useSideScroll(
  scrollerRef: RefObject<HTMLDivElement | null>,
  tableRef: RefObject<HTMLTableElement | null>,
  lastRef: RefObject<HTMLTableCellElement | null>,
) {
  const [overflows, setOverflows] = useState(false);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const scroller = scrollerRef.current;
    const table = tableRef.current;
    const last = lastRef.current;
    if (!scroller || !table || !last) return;
    const resize = new ResizeObserver(() => setOverflows(scroller.scrollWidth > scroller.clientWidth + 1));
    resize.observe(scroller);
    resize.observe(table);
    // 0.99, not 1: a column with a fractional width can stop a hair short of 1.
    const visible = new IntersectionObserver(([entry]) => setMore(entry.intersectionRatio < 0.99), {
      root: scroller,
      threshold: [0, 0.99, 1],
    });
    visible.observe(last);
    return () => {
      resize.disconnect();
      visible.disconnect();
    };
  }, [scrollerRef, tableRef, lastRef]);

  return { overflows, more: overflows && more };
}

export function MeasurementTable({ pack, onEdit, className }: MeasurementTableProps) {
  const { toast } = useToast();
  const headingId = useId();
  const [stepText, setStepText] = useState(String(DEFAULT_GRADING_STEP));
  const tableRef = useRef<HTMLTableElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const lastHeadRef = useRef<HTMLTableCellElement>(null);
  const { overflows, more } = useSideScroll(scrollerRef, tableRef, lastHeadRef);
  const addSizeRef = useRef<HTMLButtonElement>(null);
  const addPointRef = useRef<HTMLButtonElement>(null);
  // Focus to move once the edit has rendered (a new row, a new column, a removed row).
  const afterRender = useRef<(() => void) | null>(null);

  useEffect(() => {
    afterRender.current?.();
    afterRender.current = null;
  });

  const { sizes, sample_size: sample, measurements } = pack;
  const step = parseDecimal(stepText);
  const canGrade = typeof step === "number" && step > 0;
  const extraSize = nextExtraSize(sizes);

  /** The first input of a body row, or of a column in it. */
  function cellInput(row: number, column = 0): HTMLInputElement | null {
    const cells = tableRef.current?.tBodies[0]?.rows[row]?.cells;
    return cells?.[column]?.querySelector("input") ?? null;
  }

  function updateRow(index: number, patch: (measurement: Measurement) => Measurement) {
    onEdit((current) => ({
      ...current,
      measurements: current.measurements.map((measurement, i) => (i === index ? patch(measurement) : measurement)),
    }));
  }

  function addPoint() {
    const index = measurements.length;
    onEdit((current) => ({ ...current, measurements: [...current.measurements, newMeasurement(current.measurements)] }));
    afterRender.current = () => cellInput(index)?.focus();
  }

  function removePoint(index: number) {
    onEdit((current) => ({ ...current, measurements: current.measurements.filter((_, i) => i !== index) }));
    const remaining = measurements.length - 1;
    afterRender.current = () =>
      remaining > 0 ? cellInput(Math.min(index, remaining - 1))?.focus() : addPointRef.current?.focus();
  }

  function addSize() {
    if (!extraSize) return;
    const nextSizes = withSize(sizes, extraSize);
    onEdit((current) => ({ ...current, sizes: withSize(current.sizes, extraSize) }));
    // The new column's first cell; the first column is the point of measure.
    afterRender.current = () => cellInput(0, nextSizes.indexOf(extraSize) + 1)?.focus();
  }

  function removeSize(size: string) {
    onEdit((current) => withoutSize(current, size));
    afterRender.current = () => addSizeRef.current?.focus();
  }

  function grade() {
    if (!canGrade) return;
    const result = gradeGirths(measurements, sizes, sample, step);
    if (result.graded === 0) {
      toast({
        title: "Nothing to grade yet",
        description: `Fill in size ${sample} for the bust, chest, waist, hip, seat or hem sweep, then apply the grading.`,
      });
      return;
    }
    onEdit((current) => ({ ...current, measurements: result.measurements }));
    toast({
      title: `Graded ${result.graded} girth ${result.graded === 1 ? "row" : "rows"} from size ${sample}`,
    });
  }

  return (
    <section aria-labelledby={headingId} className={cx("flex flex-col gap-2", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id={headingId} className="text-17 font-semibold">
          Measurements, cm
        </h2>
        <div className="flex items-center gap-2 text-13 text-ink-2">
          <label className="flex items-center gap-1.5">
            <span>Grading +</span>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              aria-label="Grading step, cm per size on girth"
              value={stepText}
              onChange={(event) => setStepText(sanitizeDecimal(event.target.value))}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  grade();
                }
              }}
              className="h-10 w-14 border border-line bg-card px-2 text-right font-mono text-13 text-ink transition-colors hover:border-chalk pointer-coarse:h-11"
            />
            <span>per size on girth</span>
          </label>
          <Button variant="quiet" size="sm" disabled={!canGrade} onClick={grade}>
            Apply
          </Button>
        </div>
      </div>

      <div className="relative">
        <div ref={scrollerRef} className="overflow-x-auto overscroll-x-contain">
          <table
            ref={tableRef}
            className="w-full border-collapse border border-line bg-card font-mono text-13 leading-[1.3]"
          >
            <caption className="sr-only">
              Measurements in cm by size, with the tolerance. The sample size, {sample}, is highlighted.
            </caption>
            <thead>
              <tr>
                <th scope="col" className={cx(HEAD, STICKY, "text-left")}>
                  Point of measure
                  {overflows ? <EdgeRule /> : null}
                </th>
                {sizes.map((size) => (
                  <th key={size} scope="col" className={cx(HEAD, "text-right")}>
                    {isRemovableSize(size, sample) ? (
                      <span className="inline-flex items-center gap-1 align-middle">
                        {size}
                        <RowRemoveButton
                          reveal="always"
                          label={`Remove size ${size}`}
                          onClick={() => removeSize(size)}
                          compact
                          className="-my-1"
                        />
                      </span>
                    ) : (
                      size
                    )}
                  </th>
                ))}
                <th ref={lastHeadRef} scope="col" className={cx(HEAD, "text-right")}>
                  Tol. +/-
                </th>
              </tr>
            </thead>
            <tbody>
              {measurements.length === 0 ? (
                <tr>
                  <td colSpan={sizes.length + 2} className="px-2.5 py-3 font-sans text-13 text-ink-2">
                    No points of measure yet. Add the first one below.
                  </td>
                </tr>
              ) : null}
              {measurements.map((measurement, index) => {
                const name = measurement.name.trim() || "Point of measure";
                return (
                  <tr key={measurement.code} className="group border-b border-line-soft last:border-b-0">
                    <td className={cx(STICKY, "p-0")}>
                      {overflows ? <EdgeRule /> : null}
                      <span className="flex items-center pl-2.5 max-sm:w-[168px]">
                        <span className="shrink-0 text-ink">{measurement.code}</span>
                        <CellInput
                          aria-label={`Point of measure ${measurement.code}, name`}
                          value={measurement.name}
                          placeholder="Name it"
                          maxLength={MAX_LENGTH.pointName}
                          onValueChange={(value) => updateRow(index, (row) => ({ ...row, name: value }))}
                          padding="py-2 pr-8 pl-2"
                          className="min-w-0 flex-1"
                        />
                      </span>
                      <span className="absolute top-1/2 right-1 -translate-y-1/2">
                        <RowRemoveButton
                          label={`Remove point of measure ${measurement.code}`}
                          onClick={() => removePoint(index)}
                        />
                      </span>
                    </td>
                    {sizes.map((size) => (
                      <td key={size} className={cx("p-0", size === sample && "bg-indigo-soft")}>
                        <DecimalCell
                          aria-label={`${measurement.code} ${name}, size ${size}`}
                          value={measurement.values[size]}
                          max={MAX_CM}
                          onValueChange={(value) =>
                            updateRow(index, (row) => {
                              const values = { ...row.values };
                              if (value === undefined) delete values[size];
                              else values[size] = value;
                              return { ...row, values };
                            })
                          }
                        />
                      </td>
                    ))}
                    <td className="p-0">
                      <DecimalCell
                        required
                        max={MAX_TOLERANCE}
                        aria-label={`${measurement.code} ${name}, tolerance plus or minus`}
                        value={measurement.tolerance}
                        onValueChange={(value) =>
                          updateRow(index, (row) => ({ ...row, tolerance: value ?? row.tolerance }))
                        }
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {/* More sizes to the right. The table's own border stays visible beside it. */}
        <span
          aria-hidden="true"
          className={cx(
            "pointer-events-none absolute inset-y-px right-px w-10 bg-linear-to-l from-card transition-opacity",
            more ? "opacity-100" : "opacity-0",
          )}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">
        <label className="flex items-center gap-2 text-13 text-ink-2">
          Sample size
          <Select
            fill="card"
            value={sample}
            onChange={(event) => {
              const next = event.target.value;
              onEdit((current) => ({ ...current, sample_size: next }));
            }}
            className="w-20"
          >
            {sizes.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </Select>
        </label>
        {measurements.length < MAX_ROWS.measurements ? (
          <Button ref={addPointRef} variant="quiet" size="sm" onClick={addPoint}>
            Add a point of measure
          </Button>
        ) : (
          <p className="text-13 text-ink-2">A tech pack holds up to {MAX_ROWS.measurements} points of measure.</p>
        )}
        {extraSize ? (
          <Button ref={addSizeRef} variant="quiet" size="sm" onClick={addSize}>
            Add a size
          </Button>
        ) : null}
      </div>
    </section>
  );
}

/** The rule on the right edge of the point-of-measure column while the table scrolls. */
function EdgeRule() {
  return <span aria-hidden="true" className="absolute inset-y-0 right-0 w-px bg-line" />;
}

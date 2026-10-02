"use client";

import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import type { BomLine } from "@/lib/types";
import { CellInput } from "./CellInput";
import type { PackEdit } from "./MeasurementTable";
import { emptyBomLine, isPlaceholderText, MAX_LENGTH, MAX_ROWS } from "./model";
import { RowRemoveButton } from "./RowRemoveButton";

// "Bill of materials" (TechPack.dc.html:80-90): item, details and quantity per garment, each
// cell editable in place. A bracketed quantity in the data ("[qty]") is a value still to
// come, so it shows as the empty cell's placeholder. Rows are added under the table and
// removed with the control at the end of their first cell.
//
// Below sm the table fixes its columns to the screen (item, the details in what is left, a
// narrow quantity), so all three show at 390 instead of the quantity sitting off-screen; a
// long value ends in an ellipsis until its cell is focused.

export interface BomTableProps {
  bom: BomLine[];
  onEdit: PackEdit;
  className?: string;
}

const HEAD = "whitespace-nowrap border-b border-ink px-2.5 py-2 text-13 font-semibold";

export function BomTable({ bom, onEdit, className }: BomTableProps) {
  const headingId = useId();
  const tableRef = useRef<HTMLTableElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  // Focus to move once the edit has rendered (a new row, a removed row).
  const afterRender = useRef<(() => void) | null>(null);

  useEffect(() => {
    afterRender.current?.();
    afterRender.current = null;
  });

  function firstInput(row: number): HTMLInputElement | null {
    return tableRef.current?.tBodies[0]?.rows[row]?.querySelector("input") ?? null;
  }

  function update(index: number, patch: Partial<BomLine>) {
    onEdit((pack) => ({ ...pack, bom: pack.bom.map((line, i) => (i === index ? { ...line, ...patch } : line)) }));
  }

  function addRow() {
    const index = bom.length;
    onEdit((pack) => ({ ...pack, bom: [...pack.bom, emptyBomLine()] }));
    afterRender.current = () => firstInput(index)?.focus();
  }

  function removeRow(index: number) {
    onEdit((pack) => ({ ...pack, bom: pack.bom.filter((_, i) => i !== index) }));
    const remaining = bom.length - 1;
    afterRender.current = () =>
      remaining > 0 ? firstInput(Math.min(index, remaining - 1))?.focus() : addRef.current?.focus();
  }

  return (
    <section aria-labelledby={headingId} className={cx("flex flex-col gap-2", className)}>
      <h2 id={headingId} className="text-17 font-semibold">
        Bill of materials
      </h2>
      <div className="relative overflow-x-auto">
        <table
          ref={tableRef}
          className="w-full border-collapse border border-line bg-card text-14 leading-[1.3] max-sm:table-fixed"
        >
          <caption className="sr-only">Bill of materials: each item, its details and the quantity per garment.</caption>
          <colgroup>
            <col className="max-sm:w-[36%]" />
            <col />
            <col className="max-sm:w-20" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className={cx(HEAD, "text-left")}>
                Item
              </th>
              <th scope="col" className={cx(HEAD, "text-left")}>
                Details
              </th>
              <th scope="col" className={cx(HEAD, "text-right max-sm:whitespace-normal")}>
                Qty per garment
              </th>
            </tr>
          </thead>
          <tbody>
            {bom.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-2.5 py-3 text-13 text-ink-2">
                  No materials yet. Add the first row below.
                </td>
              </tr>
            ) : null}
            {bom.map((line, index) => {
              const name = line.item.trim() || `Row ${index + 1}`;
              const qtyPlaceholder = isPlaceholderText(line.qty);
              return (
                // Rows have no id of their own yet; the inputs are controlled, so index keys are safe.
                <tr key={index} className="group border-b border-line-soft last:border-b-0">
                  <td className="relative p-0">
                    <CellInput
                      aria-label={`Item, row ${index + 1}`}
                      value={line.item}
                      placeholder="Material or trim"
                      maxLength={MAX_LENGTH.item}
                      onValueChange={(item) => update(index, { item })}
                      padding="py-2 pr-8 pl-2.5"
                    />
                    <span className="absolute top-1/2 right-1 -translate-y-1/2">
                      <RowRemoveButton label={`Remove ${name}`} onClick={() => removeRow(index)} />
                    </span>
                  </td>
                  <td className="p-0">
                    <CellInput
                      aria-label={`${name}, details`}
                      value={line.details}
                      placeholder="Content, count, width, shade"
                      maxLength={MAX_LENGTH.details}
                      onValueChange={(details) => update(index, { details })}
                    />
                  </td>
                  <td className="p-0 font-mono">
                    <CellInput
                      aria-label={`${name}, quantity per garment`}
                      value={qtyPlaceholder ? "" : line.qty}
                      placeholder={qtyPlaceholder ? line.qty.trim() : "[qty]"}
                      maxLength={MAX_LENGTH.qty}
                      align="right"
                      onValueChange={(qty) => update(index, { qty })}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="pt-1">
        {bom.length < MAX_ROWS.bom ? (
          <Button ref={addRef} variant="quiet" size="sm" onClick={addRow}>
            Add a row
          </Button>
        ) : (
          <p className="text-13 text-ink-2">A tech pack holds up to {MAX_ROWS.bom} materials.</p>
        )}
      </div>
    </section>
  );
}

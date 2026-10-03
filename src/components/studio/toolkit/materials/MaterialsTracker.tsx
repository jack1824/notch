"use client";

import { Info, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { MaterialRowView, MaterialsView } from "@/lib/data/materials";
import { formatNumber } from "@/lib/materials/totals";
import { MATERIAL_KINDS, type MaterialKind } from "@/lib/materials/types";
import { STRIP_SEPARATOR } from "@/lib/range/summary";
import { focusAfterSheet } from "../range/focus-after";
import { ToolEmpty } from "../range/ToolEmpty";
import { ToolHeader } from "../range/ToolHeader";
import { MaterialSheet } from "./MaterialSheet";
import { TechPackSheet } from "./TechPackSheet";

// Fabric and trims (docs/SCREENS.md §24, docs/BRANCH_AI_PLAN.md §5.5; no mockup, so it is laid
// out like the other tools: the header with the main actions, then the work). The collection's
// cost and quantities first, then the table: each material with its swatch, supplier, price,
// the quantity each look uses, its total and cost, fabrics then trims, and the cost per look
// under it. Every sum is the engine's (src/lib/materials/totals.ts), made in the data view;
// money is in rupees, numbers and quantities in mono. A material's name opens its form;
// "Add to tech pack" puts a look's materials in the tech pack's bill of materials.
//
// From md it is a table (scrolling sideways inside its frame when a range has many looks); on
// phones each material is a block with its quantities on one line, then the looks' totals.

export interface MaterialsTrackerProps {
  view: MaterialsView;
}

const GROUP_LABEL: Record<MaterialKind, string> = { fabric: "Fabrics", trim: "Trims" };

type SheetState = { kind: "material"; row: MaterialRowView | null; key: number } | { kind: "techpack"; key: number } | null;

function Swatch({ row, className }: { row: MaterialRowView; className?: string }) {
  const swatch = row.swatch;
  if (!swatch) {
    return <span aria-hidden="true" className={cx("block shrink-0 border border-dashed border-line", className)} />;
  }
  return (
    <span className={cx("block shrink-0 overflow-hidden bg-paper-2", className)} style={swatch.src ? undefined : { backgroundColor: swatch.color }}>
      {swatch.src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={swatch.src} alt={swatch.alt ?? `${row.name} swatch`} loading="lazy" className="size-full object-cover" />
      ) : null}
    </span>
  );
}

function RowNotes({ row }: { row: MaterialRowView }) {
  if (row.notes_for_student.length === 0) return null;
  return (
    <ul className="flex flex-col gap-0.5">
      {row.notes_for_student.map((note) => (
        <li key={note.id} className="flex items-start gap-1.5 text-12 leading-[1.4] text-ink-2">
          <Info size={13} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0 text-info" />
          {note.message}
        </li>
      ))}
    </ul>
  );
}

export function MaterialsTracker({ view }: MaterialsTrackerProps) {
  const { project, rows, lookNos, looks, totals, links } = view;
  const { toast } = useToast();
  const [sheet, setSheet] = useState<SheetState>(null);
  const sheetKey = useRef(0);
  // A material just deleted, and the one to focus once its row is gone (null: "Add a material").
  const afterDelete = useRef<{ gone: string; next: string | null } | null>(null);

  function openMaterial(row: MaterialRowView | null) {
    sheetKey.current += 1;
    setSheet({ kind: "material", row, key: sheetKey.current });
  }

  const groups = MATERIAL_KINDS.map((kind) => ({ kind, rows: rows.filter((row) => row.kind === kind) })).filter((group) => group.rows.length > 0);

  // Focus lands on the next material (else the one before, else "Add a material") once the
  // sheet has closed and the page no longer shows the deleted row.
  useEffect(() => {
    const pending = afterDelete.current;
    if (!pending || sheet || rows.some((row) => row.id === pending.gone)) return;
    afterDelete.current = null;
    focusAfterSheet(...(pending.next ? [`[data-material='${pending.next}']`] : []), "[data-add-material]");
  }, [rows, sheet]);

  function deleted(id: string, name: string) {
    const shown = groups.flatMap((group) => group.rows);
    const index = shown.findIndex((row) => row.id === id);
    afterDelete.current = { gone: id, next: (shown[index + 1] ?? shown[index - 1])?.id ?? null };
    toast({ title: `Deleted ${name}` });
  }

  const actions = (
    <>
      {rows.length > 0 ? (
        <Button
          variant="outline"
          size="md"
          onClick={() => {
            sheetKey.current += 1;
            setSheet({ kind: "techpack", key: sheetKey.current });
          }}
        >
          Add to tech pack
        </Button>
      ) : null}
      {/* With no rows the empty state offers it. */}
      {rows.length > 0 ? (
        <Button variant="primary" size="md" icon={Plus} onClick={() => openMaterial(null)} data-add-material="">
          Add a material
        </Button>
      ) : null}
    </>
  );

  const nameButton = (row: MaterialRowView) => (
    <button
      type="button"
      onClick={() => openMaterial(row)}
      aria-label={`Edit ${row.name}`}
      data-material={row.id}
      className="cursor-pointer text-left text-14 font-semibold text-ink hover:underline touch-target"
    >
      {row.name}
    </button>
  );

  return (
    <div className="flex flex-col xl:min-h-dvh">
      <ToolHeader title="Fabric and trims" project={project} actions={actions} ruled />

      {rows.length === 0 ? (
        <div className="flex flex-1 flex-col px-4 py-6 sm:px-5 lg:px-7">
          <ToolEmpty
            status="No fabrics or trims yet"
            action={
              <Button variant="primary" size="md" icon={Plus} onClick={() => openMaterial(null)} data-add-material="">
                Add a material
              </Button>
            }
          >
            Add each fabric and trim with its supplier, its price and the quantity each look uses. Notch totals the
            collection and feeds the tech pack.
          </ToolEmpty>
        </div>
      ) : (
        <div className="flex flex-col gap-6 px-4 py-5 sm:px-5 lg:px-7 lg:py-6">
          <section aria-label="Collection totals" className="grid grid-cols-2 gap-x-6 gap-y-5 border-b border-line pb-5 md:grid-cols-4">
            <div className="col-span-2 flex flex-col gap-1 md:col-span-1">
              <span className="text-13 text-ink-2">Collection cost</span>
              <span className="font-mono text-28 leading-none">{totals.costLabel}</span>
              <span className="text-13 text-ink-2">{`${lookNos.length} ${lookNos.length === 1 ? "look" : "looks"}, ${rows.length} ${rows.length === 1 ? "material" : "materials"}`}</span>
            </div>
            {MATERIAL_KINDS.map((kind) => (
              <div key={kind} className="flex flex-col gap-1">
                <span className="text-13 text-ink-2">{GROUP_LABEL[kind]}</span>
                <span className="font-mono text-17">{totals.byKind[kind].costLabel}</span>
                <span className="font-mono text-12 text-ink-2">{`${totals.byKind[kind].rows} ${totals.byKind[kind].rows === 1 ? "row" : "rows"}`}</span>
              </div>
            ))}
            <div className="col-span-2 flex flex-col gap-1 md:col-span-1">
              <span className="text-13 text-ink-2">Quantities</span>
              <span className="font-mono text-14 leading-[1.5]">{totals.quantityLabel || "None yet"}</span>
              {totals.unpriced > 0 ? (
                <span className="flex items-start gap-1.5 text-12 text-ink-2">
                  <Info size={13} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0 text-info" />
                  {totals.unpriced === 1 ? "1 material has no price, so the cost leaves it out." : `${totals.unpriced} materials have no price, so the cost leaves them out.`}
                </span>
              ) : null}
            </div>
          </section>

          {/* From md: the table. */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] border-collapse border border-line bg-card text-14 leading-[1.3]">
              <caption className="sr-only">
                Fabrics and trims: supplier, price, the quantity each look uses, the total and the cost, then the cost of each look.
              </caption>
              <thead>
                <tr>
                  <th scope="col" rowSpan={2} className="border-b border-ink px-3 py-2 text-left align-bottom text-13 font-semibold">
                    Material
                  </th>
                  <th scope="col" rowSpan={2} className="border-b border-ink px-3 py-2 text-left align-bottom text-13 font-semibold">
                    Supplier
                  </th>
                  <th scope="col" rowSpan={2} className="border-b border-ink px-3 py-2 text-right align-bottom text-13 font-semibold whitespace-nowrap">
                    Price
                  </th>
                  {lookNos.length > 0 ? (
                    <th scope="colgroup" colSpan={lookNos.length} className="border-l border-line px-3 pt-2 pb-1 text-center text-13 font-semibold">
                      Quantity per look
                    </th>
                  ) : null}
                  <th scope="col" rowSpan={2} className="border-b border-l border-ink border-l-line px-3 py-2 text-right align-bottom text-13 font-semibold">
                    Total
                  </th>
                  <th scope="col" rowSpan={2} className="border-b border-ink px-3 py-2 text-right align-bottom text-13 font-semibold">
                    Cost
                  </th>
                </tr>
                <tr>
                  {lookNos.map((lookNo, index) => (
                    <th
                      key={lookNo}
                      scope="col"
                      className={cx("border-b border-ink px-2 pb-2 text-right font-mono text-12 font-normal text-ink-2", index === 0 && "border-l border-l-line")}
                    >
                      <span className="sr-only">Look </span>
                      {lookNo}
                    </th>
                  ))}
                </tr>
              </thead>
              {groups.map((group) => (
                <tbody key={group.kind}>
                  <tr>
                    <th scope="colgroup" colSpan={5 + lookNos.length} className="bg-paper-2 px-3 py-1.5 text-left text-12 font-semibold text-ink-2">
                      {GROUP_LABEL[group.kind]}
                    </th>
                  </tr>
                  {group.rows.map((row) => (
                    <tr key={row.id} className="border-b border-line-soft align-top last:border-b-0">
                      <th scope="row" className="px-3 py-2.5 text-left font-normal">
                        <div className="flex min-w-[200px] gap-3">
                          <Swatch row={row} className="size-9" />
                          <div className="flex min-w-0 flex-col gap-1">
                            {nameButton(row)}
                            {row.notes ? <span className="line-clamp-2 text-13 text-ink-2">{row.notes}</span> : null}
                            <RowNotes row={row} />
                          </div>
                        </div>
                      </th>
                      <td className="px-3 py-2.5">
                        {row.supplier || row.city ? (
                          <div className="flex flex-col gap-0.5">
                            {row.supplier ? <span>{row.supplier}</span> : null}
                            {row.city ? <span className="text-13 text-ink-2">{row.city}</span> : null}
                          </div>
                        ) : (
                          <span className="text-13 whitespace-nowrap text-chalk">Not added</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-13 whitespace-nowrap">
                        {row.priceLabel ?? <span className="font-sans text-chalk">No price</span>}
                      </td>
                      {lookNos.map((lookNo, index) => {
                        const qty = row.qtyByLook[lookNo];
                        return (
                          <td key={lookNo} className={cx("px-2 py-2.5 text-right font-mono text-13", index === 0 && "border-l border-line")}>
                            {qty ? formatNumber(qty) : <span className="sr-only">None</span>}
                          </td>
                        );
                      })}
                      <td className="border-l border-line px-3 py-2.5 text-right font-mono text-13 whitespace-nowrap">{row.totalQtyLabel}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-13 whitespace-nowrap">
                        {row.totalCostLabel ?? <span className="font-sans text-chalk">No price</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
              <tfoot>
                <tr className="border-t border-ink">
                  <th scope="row" colSpan={3} className="px-3 py-2.5 text-left text-13 font-semibold">
                    Cost per look
                  </th>
                  {looks.map((look, index) => (
                    <td key={look.lookNo} className={cx("px-2 py-2.5 text-right align-top font-mono text-12", index === 0 && "border-l border-line")}>
                      {look.costLabel ?? <span className="font-sans text-chalk">None</span>}
                      {look.unpriced > 0 ? <span className="block font-sans text-11 text-ink-2">{`+${look.unpriced} unpriced`}</span> : null}
                    </td>
                  ))}
                  <td className="border-l border-line px-3 py-2.5" />
                  <td className="px-3 py-2.5 text-right font-mono text-13 font-medium whitespace-nowrap">{totals.costLabel}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Phones: a block per material, then the looks. */}
          <div className="flex flex-col gap-6 md:hidden">
            {groups.map((group) => (
              <section key={group.kind} aria-label={GROUP_LABEL[group.kind]} className="flex flex-col">
                <h2 className="border-b border-ink pb-1.5 text-13 font-semibold">{GROUP_LABEL[group.kind]}</h2>
                <ul className="flex flex-col">
                  {group.rows.map((row) => (
                    <li key={row.id} className="flex gap-3 border-b border-line py-3">
                      <Swatch row={row} className="size-11" />
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        {nameButton(row)}
                        <span className="text-13 text-ink-2">
                          {[row.supplier, row.city].filter(Boolean).join(", ") || "No supplier added"}
                        </span>
                        <span className="font-mono text-12">
                          {[row.priceLabel ?? "No price", row.totalQtyLabel, row.totalCostLabel].filter(Boolean).join(STRIP_SEPARATOR)}
                        </span>
                        {Object.keys(row.qtyByLook).length > 0 ? (
                          <span className="font-mono text-12 whitespace-pre-wrap text-ink-2">
                            {Object.entries(row.qtyByLook)
                              .map(([lookNo, qty]) => `Look ${lookNo}: ${formatNumber(qty)}`)
                              .join(STRIP_SEPARATOR)}
                          </span>
                        ) : null}
                        <RowNotes row={row} />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {looks.length > 0 ? (
              <section aria-label="Cost per look" className="flex flex-col">
                <h2 className="border-b border-ink pb-1.5 text-13 font-semibold">Cost per look</h2>
                <ul className="flex flex-col">
                  {looks.map((look) => (
                    <li key={look.lookNo} className="flex items-baseline gap-3 border-b border-line py-2.5">
                      <span className="text-14">{`Look ${look.lookNo}`}</span>
                      <span className="ml-auto text-right font-mono text-12 text-ink-2">{look.quantityLabel || "Nothing yet"}</span>
                      <span className="w-20 text-right font-mono text-13">{look.costLabel ?? "None"}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </div>
      )}

      {sheet?.kind === "material" ? (
        <MaterialSheet
          key={sheet.key}
          open
          onOpenChange={(open) => (open ? null : setSheet(null))}
          projectId={project.id}
          material={sheet.row ? { id: sheet.row.id, input: sheet.row.input } : null}
          lookNos={lookNos}
          looksHelp={{ rangeHref: view.rangePlanner ? view.links.range : null, workbenchHref: view.links.workbench }}
          pictures={view.pictures}
          onSaved={(name, isNew) => toast({ title: isNew ? `Added ${name}` : `Saved ${name}` })}
          onDeleted={(name) => (sheet.row ? deleted(sheet.row.id, name) : undefined)}
        />
      ) : null}
      {sheet?.kind === "techpack" ? (
        <TechPackSheet
          key={sheet.key}
          open
          onOpenChange={(open) => (open ? null : setSheet(null))}
          projectId={project.id}
          techPack={view.techPack}
          bomByLook={view.bomByLook}
          techPackHref={links.techPack}
          onAdded={(summary) => toast({ title: summary, action: { label: "Open the tech pack", href: links.techPack } })}
        />
      ) : null}
    </div>
  );
}

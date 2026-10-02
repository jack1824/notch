"use client";

import { useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { cx } from "@/lib/cx";

// One of the draft's three editing grids, threading, tie-up or treadling, drawn as the
// mockup's (WeaveStudio.dc.html:20, 51-73): square cells 1px apart on the line color inside a
// border, marked cells in ink, empty ones in card. Clicking a cell asks the studio to toggle it
// (the engine decides what that means: a threading or treadling column holds one mark, a
// tie-up cell switches on and off).
//
// A real ARIA grid, so it works without a pointer: one tab stop, the arrow keys move between
// cells, Home and End go to the ends of a row, and Space or Enter toggles. Each cell names
// itself ("End 5, shaft 2") and says whether it is marked (aria-selected). Clicks and keys are
// handled once on the grid, not on each of its cells, so a 400-end threading stays light.

export interface DraftGridProps {
  /** Names the grid: "Threading, 24 ends on 4 shafts". */
  label: string;
  rows: number;
  cols: number;
  /** Cell size in px, 13 as drawn. */
  cell: number;
  isOn: (row: number, col: number) => boolean;
  onToggle: (row: number, col: number) => void;
  /** How a cell is read out: "End 5, shaft 2". */
  cellLabel: (row: number, col: number) => string;
  className?: string;
}

const clamp = (value: number, max: number) => Math.min(Math.max(0, value), Math.max(0, max));

function cellAt(target: EventTarget): { row: number; col: number } | null {
  const element = (target as HTMLElement).closest<HTMLElement>("[data-col]");
  if (!element) return null;
  return { row: Number(element.dataset.row), col: Number(element.dataset.col) };
}

export function DraftGrid({ label, rows, cols, cell, isOn, onToggle, cellLabel, className }: DraftGridProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  // The cell that holds the grid's one tab stop. Kept inside the grid when it shrinks.
  const [active, setActive] = useState({ row: 0, col: 0 });
  const activeRow = clamp(active.row, rows - 1);
  const activeCol = clamp(active.col, cols - 1);

  function focusCell(row: number, col: number) {
    const next = { row: clamp(row, rows - 1), col: clamp(col, cols - 1) };
    setActive(next);
    rootRef.current?.querySelector<HTMLElement>(`[data-row="${next.row}"][data-col="${next.col}"]`)?.focus();
  }

  function onClick(event: MouseEvent<HTMLDivElement>) {
    const at = cellAt(event.target);
    if (!at) return;
    setActive(at);
    onToggle(at.row, at.col);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const at = cellAt(event.target) ?? { row: activeRow, col: activeCol };
    const moves: Record<string, [number, number] | undefined> = {
      ArrowUp: [at.row - 1, at.col],
      ArrowDown: [at.row + 1, at.col],
      ArrowLeft: [at.row, at.col - 1],
      ArrowRight: [at.row, at.col + 1],
      Home: event.ctrlKey ? [0, 0] : [at.row, 0],
      End: event.ctrlKey ? [rows - 1, cols - 1] : [at.row, cols - 1],
      PageUp: [at.row - 8, at.col],
      PageDown: [at.row + 8, at.col],
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      focusCell(move[0], move[1]);
      return;
    }
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      onToggle(at.row, at.col);
    }
  }

  return (
    <div
      ref={rootRef}
      role="grid"
      aria-label={label}
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={cx("flex w-max flex-col gap-px border border-chalk/45 bg-line select-none", className)}
      style={{ ["--cell" as string]: `${cell}px` }}
    >
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} role="row" className="flex gap-px">
          {Array.from({ length: cols }, (_, col) => {
            const on = isOn(row, col);
            const tabStop = row === activeRow && col === activeCol;
            return (
              <div
                key={col}
                role="gridcell"
                aria-selected={on}
                aria-label={cellLabel(row, col)}
                tabIndex={tabStop ? 0 : -1}
                data-row={row}
                data-col={col}
                className={cx(
                  "relative size-(--cell) shrink-0 cursor-pointer forced-color-adjust-none",
                  "focus-visible:z-10 focus-visible:outline-offset-1",
                  on ? "bg-ink" : "bg-card hover:bg-paper-2",
                )}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

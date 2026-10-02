import { hexToRgb, rgbToHex } from "../color";
import type { Hex } from "../types";
import { compressColors, expandRuns, normalizeHex } from "./colors";
import { clampInt, draftProblems } from "./draft";
import {
  DEFAULT_EPI,
  DEFAULT_PPI,
  INDIGO,
  KORA,
  WEAVE_LIMITS,
  type Draft,
  type NamedDraft,
} from "./types";

// WIF export and import for the Weave Draft Studio (docs/BRANCH_AI_PLAN.md §4.3, line 122:
// "WIF (Weaving Information File, plain-text standard) for loom software"; docs/SCREENS.md
// §18, line 258; the mockup's "Export WIF for loom software", WeaveStudio.dc.html:33).
//
// Follows the WIF 1.1 specification (Ravi Nielsen and the WIF list, April 20, 1997): an INI
// style text file. Every file has [WIF] (Version, Date and Developers are fixed constants of
// the spec, then Source Program) and [CONTENTS], which lists each other section as true.
// Sections and keys are read without regard to case or order; ";" starts a comment line, and
// a comment may follow a number or a boolean but not a text value; booleans are
// true/on/yes/1 or false/off/no/0, and a missing optional boolean is false. Shafts, treadles,
// ends and picks count from 1, and 0 means unused. Data sections may be sparse: a thread with
// no line keeps the defaults from [WARP] and [WEFT] (color) or 0 (shafts and treadles).
//
// Writing: sections in the order the spec's appendix suggests for one-pass readers ([WIF],
// [CONTENTS], [COLOR PALETTE], [TEXT], [WEAVING], [WARP], [WEFT], then the data), CRLF line
// ends, "Rising Shed=true" (the studio's tie-up lists the shafts that rise), RGB in 0-255,
// EPI and PPI as the thread spacing in inches (1 / EPI). Unthreaded ends, picks with no
// treadle and treadles tied to nothing are left out, as the spec allows.
//
// Reading also handles what other loom software writes: a sinking shed (the tie-up is flipped
// so the cloth looks the same), several treadles on one pick and liftplans (each different
// lift becomes a treadle, up to 10), other palette ranges, centimeter and decipoint units, and
// an end on two shafts (it keeps the first). Drafts over the v1 limits (§4.3, line 118) are
// refused when the cloth would change, and cut to 400 ends or picks with a warning otherwise;
// an EPI or PPI outside 1 to 500 opens at the nearest of those with a warning. A file with no
// treadled pick (the studio's own export of a draft not yet treadled) opens with empty picks.

/** The program name written to [WIF] Source Program. */
export const WIF_SOURCE_PROGRAM = "Notch";
/** The version written to [WIF] Source Version. */
export const WIF_SOURCE_VERSION = "1.0";

const EOL = "\r\n";
const { minShafts, maxShafts, minTreadles, maxTreadles, maxEnds, maxPicks, minDensity, maxDensity } = WEAVE_LIMITS;

/** A text value on one line (a WIF key line cannot hold a line break). */
function textValue(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

/** A real number without float noise: 1 / 36 → "0.02777778". */
function realValue(value: number): string {
  return String(Number(value.toFixed(8)));
}

/**
 * The draft as WIF 1.1 text, ready to save as a .wif file. Pass the draft's name for the
 * [TEXT] Title. Throws when the draft is not valid (see `draftProblems`).
 */
export function writeWif(draft: Draft & { name?: string }, options: { author?: string } = {}): string {
  const problems = draftProblems(draft);
  if (problems.length > 0) throw new RangeError(`This draft cannot be exported yet. ${problems[0]}`);

  const ends = draft.threading.length;
  const picks = draft.treadling.length;
  const table: Hex[] = [];
  const colorIndex = (hex: Hex) => {
    const value = normalizeHex(hex);
    let index = table.indexOf(value);
    if (index < 0) index = table.push(value) - 1;
    return index + 1;
  };
  const warp = expandRuns(draft.warp_colors, ends, INDIGO).map(colorIndex);
  const weft = expandRuns(draft.weft_colors, picks, KORA).map(colorIndex);

  const title = textValue(draft.name ?? "");
  const author = textValue(options.author ?? "");
  const text = [title && `Title=${title}`, author && `Author=${author}`].filter(Boolean) as string[];

  const sections: [string, string[]][] = [
    ["COLOR PALETTE", [`Entries=${table.length}`, "Range=0,255"]],
    ...(text.length > 0 ? [["TEXT", text] as [string, string[]]] : []),
    ["WEAVING", [`Shafts=${draft.shafts}`, `Treadles=${draft.treadles}`, "Rising Shed=true"]],
    ["WARP", [`Threads=${ends}`, `Color=${warp[0]}`, "Units=Inches", `Spacing=${realValue(1 / draft.epi)}`]],
    ["WEFT", [`Threads=${picks}`, `Color=${weft[0]}`, "Units=Inches", `Spacing=${realValue(1 / draft.ppi)}`]],
    ["COLOR TABLE", table.map((hex, k) => `${k + 1}=${hexToRgb(hex).join(",")}`)],
    ["THREADING", draft.threading.flatMap((shaft, i) => (shaft === null ? [] : [`${i + 1}=${shaft + 1}`]))],
    [
      "TIEUP",
      draft.tieup.flatMap((lifts, t) => (lifts.length === 0 ? [] : [`${t + 1}=${lifts.map((s) => s + 1).join(",")}`])),
    ],
    ["TREADLING", draft.treadling.flatMap((treadle, j) => (treadle === null ? [] : [`${j + 1}=${treadle + 1}`]))],
    ["WARP COLORS", warp.map((c, i) => `${i + 1}=${c}`)],
    ["WEFT COLORS", weft.map((c, j) => `${j + 1}=${c}`)],
  ];

  const all: [string, string[]][] = [
    [
      "WIF",
      [
        "Version=1.1",
        "Date=April 20, 1997",
        "Developers=wif@mhsoft.com",
        `Source Program=${WIF_SOURCE_PROGRAM}`,
        `Source Version=${WIF_SOURCE_VERSION}`,
      ],
    ],
    ["CONTENTS", sections.map(([name]) => `${name}=true`)],
    ...sections,
  ];
  return all.map(([name, lines]) => [`[${name}]`, ...lines].join(EOL)).join(EOL + EOL) + EOL;
}

/** A file name for the export: "Kora twill" → "kora-twill.wif". */
export function wifFileName(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return `${slug || "weave-draft"}.wif`;
}

// ---------------------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------------------

export type WifImport =
  | { ok: true; draft: NamedDraft; warnings: string[] }
  | { ok: false; error: string };

type Section = Map<string, string>;

/** Sections by upper-case name; keys lower-case. The first of a duplicate key wins. */
function readIni(text: string): Map<string, Section> {
  const ini = new Map<string, Section>();
  let current: Section | null = null;
  for (const raw of text.replace(/^﻿/, "").split(/\r\n|\r|\n/)) {
    const line = raw.trim();
    if (line === "" || line.startsWith(";")) continue;
    if (line.startsWith("[")) {
      const close = line.indexOf("]");
      if (close < 0) {
        current = null;
        continue;
      }
      const name = line.slice(1, close).trim().replace(/\s+/g, " ").toUpperCase();
      current = ini.get(name) ?? new Map<string, string>();
      ini.set(name, current);
      continue;
    }
    if (!current) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim().replace(/\s+/g, " ").toLowerCase();
    if (!current.has(key)) current.set(key, line.slice(eq + 1).trim());
  }
  return ini;
}

/** A number or boolean value without its trailing comment. */
const bare = (value: string | undefined) => (value ?? "").split(";")[0].trim();

function toInt(value: string | undefined): number | null {
  const s = bare(value);
  return /^[+-]?\d+$/.test(s) ? Number(s) : null;
}

function toInts(value: string | undefined): number[] | null {
  const s = bare(value);
  if (s === "") return [];
  const parts = s.split(",").map((part) => part.trim());
  return parts.every((part) => /^[+-]?\d+$/.test(part)) ? parts.map(Number) : null;
}

function toReal(value: string | undefined): number | null {
  const s = bare(value);
  return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) ? Number(s) : null;
}

function toBool(value: string | undefined): boolean | null {
  const s = bare(value).toLowerCase();
  if (["true", "on", "yes", "1"].includes(s)) return true;
  if (["false", "off", "no", "0"].includes(s)) return false;
  return null;
}

function maxKey(map: Map<number, unknown>): number {
  let max = 0;
  for (const key of map.keys()) if (key > max) max = key;
  return max;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const fail = (error: string): WifImport => ({ ok: false, error });

/**
 * Reads a .wif file into a draft. Returns `ok: false` with a message for the student when
 * the file cannot become a draft, or the draft and any warnings about what changed on the way
 * in.
 */
export function parseWif(text: string): WifImport {
  if (typeof text !== "string" || text.trim() === "") {
    return fail("This file is empty. Choose a .wif file saved from loom software.");
  }
  const ini = readIni(text);
  if (!ini.has("WIF")) {
    return fail("This is not a WIF weaving file. Choose a .wif file saved from loom software.");
  }

  const contents = ini.get("CONTENTS");
  // The spec says only sections listed true in [CONTENTS] exist. Some writers forget to list
  // one, so a section that is present is read unless [CONTENTS] says false.
  const section = (name: string): Section | undefined => {
    const listed = contents?.get(name.toLowerCase());
    if (listed !== undefined && toBool(listed) === false) return undefined;
    return ini.get(name);
  };

  let skipped = 0;
  const data = (name: string): Map<number, number[]> => {
    const out = new Map<number, number[]>();
    for (const [key, value] of section(name) ?? []) {
      const index = /^\d+$/.test(key) ? Number(key) : 0;
      const values = toInts(value);
      if (index < 1 || values === null) {
        skipped++;
        continue;
      }
      out.set(index, values);
    }
    return out;
  };

  const warnings: string[] = [];
  const weaving = section("WEAVING");
  const declaredShafts = toInt(weaving?.get("shafts")) ?? 0;
  const declaredTreadles = toInt(weaving?.get("treadles")) ?? 0;
  const rising = toBool(weaving?.get("rising shed")) ?? false;

  const threadingData = data("THREADING");
  const tieupData = data("TIEUP");
  const treadlingData = data("TREADLING");
  const liftplanData = data("LIFTPLAN");
  const warpColorData = data("WARP COLORS");
  const weftColorData = data("WEFT COLORS");
  const warpSection = section("WARP");
  const weftSection = section("WEFT");

  // Size
  let ends = toInt(warpSection?.get("threads")) ?? 0;
  if (ends <= 0) ends = Math.max(maxKey(threadingData), maxKey(warpColorData));
  if (ends <= 0) return fail("This file has no warp ends. Save the draft again with its threading.");

  // The treadling, or the liftplan when only that has data. With neither (a draft saved before
  // any pick was treadled), the picks open empty, ready to treadle.
  const useLiftplan = treadlingData.size === 0 && liftplanData.size > 0;
  const useTreadling = !useLiftplan;
  let picks = toInt(weftSection?.get("threads")) ?? 0;
  if (picks <= 0) picks = Math.max(maxKey(useTreadling ? treadlingData : liftplanData), maxKey(weftColorData));
  if (picks <= 0) {
    return fail("This file has no treadling or liftplan, so there is no cloth to draw. Save the draft again with its treadling.");
  }
  if (treadlingData.size === 0 && liftplanData.size === 0 && !section("TREADLING") && !section("LIFTPLAN")) {
    warnings.push("This file has no treadling, so the drawdown starts empty. Choose a treadle for each pick in the treadling grid.");
  }

  if (ends > maxEnds) {
    warnings.push(`This draft has ${ends} ends. The first ${maxEnds} came in, the most the studio takes for now.`);
    ends = maxEnds;
  }
  if (picks > maxPicks) {
    warnings.push(`This draft has ${picks} picks. The first ${maxPicks} came in, the most the studio takes for now.`);
    picks = maxPicks;
  }

  // Threading (1-based shafts, 0 = none)
  let multiShaft = false;
  const threaded = Array.from({ length: ends }, (_, i) => {
    const shafts = (threadingData.get(i + 1) ?? []).filter((s) => s > 0);
    if (shafts.length > 1) multiShaft = true;
    return shafts[0] ?? 0;
  });
  if (multiShaft) {
    warnings.push("Some ends were threaded on more than one shaft. Each kept only its first shaft, so check the drawdown.");
  }

  // Shafts: only shafts that carry ends change the cloth.
  const usedShafts = threaded.reduce((max, s) => Math.max(max, s), 0);
  if (usedShafts > maxShafts) {
    return fail(
      `This draft threads ends on ${usedShafts} shafts. The studio works with up to ${maxShafts} for now, so choose a draft with ${maxShafts} shafts or fewer.`,
    );
  }
  let shafts: number;
  if (declaredShafts > maxShafts) {
    shafts = Math.max(usedShafts, minShafts);
    warnings.push(`This draft was set up for ${declaredShafts} shafts but uses ${usedShafts}, so it opens with ${shafts}.`);
  } else {
    shafts = Math.max(declaredShafts, usedShafts, minShafts);
  }
  const allShafts = Array.from({ length: shafts }, (_, s) => s);
  /** 1-based list → sorted unique 0-based shafts that exist. */
  const toShafts = (list: readonly number[]) =>
    [...new Set(list.filter((s) => s >= 1 && s <= shafts).map((s) => s - 1))].sort((a, b) => a - b);
  const complement = (lifted: readonly number[]) => allShafts.filter((s) => !lifted.includes(s));
  /** Shafts that rise when these are tied (or lifted), in the file's shed. */
  const risingSet = (tied: readonly number[]) => (rising ? toShafts(tied) : complement(toShafts(tied)));

  if (!rising) warnings.push("This draft was made for a sinking shed. It was turned into a rising shed, so the cloth looks the same.");

  // Treadles
  let treadles: number;
  let tieup: number[][];
  let treadling: (number | null)[];

  const pressed = Array.from({ length: picks }, (_, j) =>
    (useTreadling ? (treadlingData.get(j + 1) ?? []) : []).filter((t) => t > 0),
  );
  const usedTreadles = pressed.reduce((max, list) => Math.max(max, ...list), 0);
  const onePerPick = useTreadling && pressed.every((list) => list.length <= 1);
  const simpleCount = declaredTreadles > maxTreadles ? usedTreadles : Math.max(declaredTreadles, usedTreadles);

  if (onePerPick && simpleCount <= maxTreadles) {
    treadles = Math.max(simpleCount, minTreadles);
    const used = new Set(pressed.flat());
    tieup = Array.from({ length: treadles }, (_, t) => {
      const tied = toShafts(tieupData.get(t + 1) ?? []);
      // In a sinking shed an untied treadle would lift every shaft; one no pick uses stays empty.
      if (tied.length === 0 && !used.has(t + 1)) return [];
      return rising ? tied : complement(tied);
    });
    treadling = pressed.map((list) => (list.length === 0 ? null : list[0] - 1));
    if (declaredTreadles > maxTreadles) {
      warnings.push(`This draft was set up for ${declaredTreadles} treadles but uses ${usedTreadles}, so it opens with ${treadles}.`);
    }
  } else {
    // Each different lift becomes a treadle, in order of first use.
    const lifts: (number[] | null)[] = useTreadling
      ? pressed.map((list) => {
          if (list.length === 0) return null;
          const tied = list.flatMap((t) => tieupData.get(t) ?? []);
          return risingSet(tied);
        })
      : Array.from({ length: picks }, (_, j) => {
          const list = (liftplanData.get(j + 1) ?? []).filter((s) => s > 0);
          return list.length === 0 ? null : risingSet(list);
        });
    const byKey = new Map<string, number>();
    tieup = [];
    treadling = lifts.map((set) => {
      if (set === null) return null;
      const key = set.join(",");
      let t = byKey.get(key);
      if (t === undefined) {
        t = tieup.push(set) - 1;
        byKey.set(key, t);
      }
      return t;
    });
    if (tieup.length > maxTreadles) {
      return fail(
        `This draft needs ${tieup.length} different lifts, more than the ${maxTreadles} treadles the studio works with for now. Choose a draft with ${maxTreadles} treadles or fewer.`,
      );
    }
    while (tieup.length < minTreadles) tieup.push([]);
    treadles = tieup.length;
    if (useLiftplan) warnings.push("This draft lifts shafts directly (a liftplan), so each different lift became a treadle.");
    else if (!onePerPick) warnings.push("Some picks pressed more than one treadle. Each combination became a treadle of its own.");
    else warnings.push(`This draft used ${simpleCount} treadles, so treadles that lift the same shafts were combined.`);
  }

  // Colors
  const range = toInts(section("COLOR PALETTE")?.get("range"));
  const [low, high] = range && range.length === 2 && range[1] > range[0] ? range : [0, 255];
  const scale = (v: number) => Math.min(255, Math.max(0, Math.round(((v - low) / (high - low)) * 255)));
  const table = new Map<number, Hex>();
  for (const [index, rgb] of data("COLOR TABLE")) {
    if (rgb.length >= 3) table.set(index, rgbToHex([scale(rgb[0]), scale(rgb[1]), scale(rgb[2])]));
  }
  const defaultColor = (sec: Section | undefined, fallback: Hex): Hex => {
    const color = toInts(sec?.get("color"));
    if (!color || color.length === 0) return fallback;
    if (table.has(color[0])) return table.get(color[0])!;
    if (color.length >= 4) return rgbToHex([scale(color[1]), scale(color[2]), scale(color[3])]);
    return fallback;
  };
  const warpDefault = defaultColor(warpSection, INDIGO);
  const weftDefault = defaultColor(weftSection, KORA);
  const threadColor = (map: Map<number, number[]>, n: number, fallback: Hex) => {
    const index = map.get(n)?.[0];
    return index !== undefined && table.has(index) ? table.get(index)! : fallback;
  };
  const warpColors = Array.from({ length: ends }, (_, i) => threadColor(warpColorData, i + 1, warpDefault));
  const weftColors = Array.from({ length: picks }, (_, j) => threadColor(weftColorData, j + 1, weftDefault));

  if (skipped > 0) warnings.push(`${plural(skipped, "line")} in the file could not be read and ${skipped === 1 ? "was" : "were"} skipped.`);

  // Densities: whole threads per inch within the studio's range, saying when that changed one.
  const density = (sec: Section | undefined, fallback: number, label: string): number => {
    const perInch = threadsPerInch(sec);
    if (perInch === null) return fallback;
    const value = clampInt(perInch, minDensity, maxDensity);
    const shown = perInch >= 10 ? Math.round(perInch) : Number(perInch.toPrecision(2));
    if (Math.round(perInch) > maxDensity) {
      warnings.push(`This draft has ${shown} ${label} per inch, more than the studio takes. It opens with ${value}, so set the ${label} per inch you need.`);
    } else if (Math.round(perInch) < minDensity) {
      warnings.push(`This draft has ${shown} ${label} per inch, fewer than the studio takes. It opens with ${value}, so set the ${label} per inch you need.`);
    }
    return value;
  };
  const epi = density(warpSection, DEFAULT_EPI, "ends");
  const ppi = density(weftSection, DEFAULT_PPI, "picks");

  const title = (section("TEXT")?.get("title") ?? "").replace(/\/\//g, " ").replace(/\s+/g, " ").trim();
  const draft: NamedDraft = {
    name: title || "Imported draft",
    shafts,
    treadles,
    threading: threaded.map((s) => (s >= 1 && s <= shafts ? s - 1 : null)),
    tieup,
    treadling,
    warp_colors: compressColors(warpColors),
    weft_colors: compressColors(weftColors),
    epi,
    ppi,
  };
  return { ok: true, draft, warnings };
}

/** Threads per inch from a [WARP] or [WEFT] section's Spacing and Units, not rounded; null without them. */
function threadsPerInch(section: Section | undefined): number | null {
  const spacing = toReal(section?.get("spacing"));
  if (spacing === null || spacing <= 0) return null;
  const units = (section?.get("units") ?? "").trim().toLowerCase();
  if (units.startsWith("inch")) return 1 / spacing;
  if (units.startsWith("cent")) return 2.54 / spacing;
  if (units.startsWith("deci")) return 720 / spacing;
  return null;
}

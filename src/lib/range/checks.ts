import { capitalize, counted, lookList } from "./format";
import { isEmptyLook, lengthRank } from "./looks";
import { summarizeRange, type FabricSource, type RangeSummary } from "./summary";
import { SLOT_LABELS, type GarmentLength, type RangeArea, type RangeLook } from "./types";

// The range plan's rule-based checks: the flags of the summary strip (RangePlanner.dc.html:56,
// :58, in warning text) and the observations of the Range Critic panel (:115-119) that rules
// can make without AI. The plan asks the strip to flag "repetition and gaps (e.g. "all midi",
// "no outerwear", "one color dominates 70%")" (docs/BRANCH_AI_PLAN.md:154; SCREENS.md §23).
// The AI critique itself is N3 (critic.ts gives it its input).
//
// The rules:
// - Empty looks, once the plan has pieces: "Look 3 is empty" (gaps).
// - Silhouette, from where each look ends (lookEnd): every look at one length gives "All
//   looks end at the ankle"; one length at DOMINANT_SHARE of the looks or more gives "5 of 6
//   looks end at the ankle" (the critic's "Five of six looks end at the ankle", :116). The
//   mockup's strip says "Ankle dominates" (:56), but the Lengths line above it counts pieces
//   (lengthLine) and this counts looks, so the strip could read "Hip 7 | Ankle 5" over "Ankle
//   dominates". The message names what it counted instead.
// - Color: one palette color on DOMINANT_SHARE of the colored pieces or more, as the strip
//   rounds it, gives "Indigo is 72% of the range" (the plan's 70%). A color in only one look
//   is a note: "Unbleached appears only in look 5" (the critic's color observation, :117).
// - Layers: outerwear and accessories are the layers a look can do without, unlike top,
//   bottom and dress, which stand in for each other. Every look with pieces but without the
//   layer is a gap: "No outerwear" when no look has it (the plan's example), "No outerwear in
//   looks 1 to 3" when most looks have it (the mockup's flag, :58), "Outerwear only in look
//   4" when few do. Outerwear gaps are warnings, accessory gaps notes. The rule is monotonic:
//   taking a layer out of a look never clears a flag, it only adds that look to it.
// - Notes for pieces still missing a length, color or fabric, which the counts leave out.
// Balance and layer checks wait for MIN_LOOKS_FOR_BALANCE looks with pieces: one or two
// looks cannot show a rhythm. Fabric is counted but never flagged: one fabric across a range
// (all denim, all khadi) is usually the point.
//
// Warnings show in the summary strip (stripFlags); notes only in the critic panel. The
// critic's "Zero waste" observation (:119) needs judgement and stays with the AI.
//
// Flag ids let a dismissed flag stay dismissed. A finding about particular looks (empty
// looks, a layer gap, a color in one look, pieces missing data) carries those looks in its
// id, so when the finding spreads to another look it comes back as a new flag. A finding
// about the whole range (where looks end, a dominant color, a layer missing everywhere) keeps
// one id per length, color or layer while it holds.

/** "One color dominates 70%" (docs/BRANCH_AI_PLAN.md:154), used for lengths too. */
export const DOMINANT_SHARE = 0.7;

/** Looks with pieces before balance and layer checks run. */
export const MIN_LOOKS_FOR_BALANCE = 3;

export type FlagLevel = "warning" | "note";

export interface RangeFlag {
  /**
   * Stable for the same finding, so a dismissed flag can stay dismissed: "layer-gap:
   * outerwear:1,2,3". Findings about particular looks include them, so a gap that spreads
   * to another look gets a new id; findings about the whole range do not.
   */
  id: string;
  area: RangeArea;
  /** Warnings show in the summary strip; notes only in the critic panel. */
  level: FlagLevel;
  /** Short, for the strip: "5 of 6 looks end at the ankle". */
  message: string;
  /** One or two sentences: what was found and what the student can do. */
  detail: string;
  /** The looks involved, ascending. For a layer gap, the looks without the layer. */
  looks: number[];
}

/** "at the ankle", "at midi length" */
const ENDS_AT: Record<GarmentLength, string> = {
  crop: "at crop length",
  hip: "at the hip",
  knee: "at the knee",
  midi: "at midi length",
  ankle: "at the ankle",
  floor: "at the floor",
};

/** "empty-looks:7,8": the id of a finding about these looks. */
function lookId(base: string, nos: readonly number[]): string {
  return `${base}:${nos.join(",")}`;
}

/** "Look 3 is" / "Looks 1 to 3 are", for the start of a sentence. */
function looksAre(nos: number[], singular: string, plural: string): string {
  return `${capitalize(lookList(nos))} ${nos.length === 1 ? singular : plural}`;
}

function emptyLooks(looks: readonly RangeLook[], summary: RangeSummary): RangeFlag[] {
  if (summary.pieces === 0) return [];
  const empty = looks.flatMap((look, index) => (isEmptyLook(look) ? [index + 1] : []));
  if (empty.length === 0) return [];
  return [
    {
      id: lookId("empty-looks", empty),
      area: "gaps",
      level: "warning",
      message: looksAre(empty, "is empty", "are empty"),
      detail: `Add pieces to ${lookList(empty)}, or remove ${empty.length === 1 ? "it" : "them"}.`,
      looks: empty,
    },
  ];
}

function silhouette(summary: RangeSummary): RangeFlag[] {
  if (summary.filledLooks < MIN_LOOKS_FOR_BALANCE) return [];
  const byLength = new Map<GarmentLength, number[]>();
  for (const { look_no, end } of summary.lookEnds) {
    if (end !== null) byLength.set(end, [...(byLength.get(end) ?? []), look_no]);
  }
  const withLength = [...byLength.values()].reduce((sum, nos) => sum + nos.length, 0);
  if (withLength === 0) return [];

  // Most looks first; on a tie, the longer length.
  const [length, nos] = [...byLength.entries()].sort(
    (a, b) => b[1].length - a[1].length || lengthRank(b[0]) - lengthRank(a[0]),
  )[0];
  if (nos.length / withLength < DOMINANT_SHARE) return [];

  const all = nos.length === summary.filledLooks;
  const of = withLength < summary.filledLooks ? `${withLength} looks with a length` : `${withLength} looks`;
  // Counted in looks, never pieces, so it cannot contradict the Lengths line above it.
  const ends = `${all ? "All looks" : `${nos.length} of ${of}`} end ${ENDS_AT[length]}`;
  return [
    {
      id: all ? `length-all:${length}` : `length-dominant:${length}`,
      area: "silhouette",
      level: "warning",
      message: ends,
      detail: `${all ? `All ${nos.length} looks end ${ENDS_AT[length]}` : ends}. If that rhythm is not intended, change the length in one look.`,
      looks: nos,
    },
  ];
}

function colorBalance(summary: RangeSummary): RangeFlag[] {
  if (summary.filledLooks < MIN_LOOKS_FOR_BALANCE || summary.colors.length === 0) return [];
  const flags: RangeFlag[] = [];
  const colored = summary.colors.reduce((sum, share) => sum + share.count, 0);
  const [top] = summary.colors;
  // The shown percent decides, so the strip never shows "Indigo 70%" without the flag.
  if (top.percent >= DOMINANT_SHARE * 100) {
    flags.push({
      id: `color-dominant:${top.color.hex.toUpperCase()}`,
      area: "color",
      level: "warning",
      message: `${top.color.name} is ${top.percent}% of the range`,
      detail: `${top.color.name} is on ${top.count} of ${counted(colored, "colored piece", "colored pieces")}. For more contrast, bring another palette color into a few looks.`,
      looks: top.looks,
    });
  }
  for (const share of summary.colors) {
    if (share.looks.length !== 1) continue;
    flags.push({
      id: lookId(`color-single:${share.color.hex.toUpperCase()}`, share.looks),
      area: "color",
      level: "note",
      message: `${share.color.name} appears only in ${lookList(share.looks)}`,
      detail: `Use it in another look so it reads as part of the story, or keep it as an accent.`,
      looks: share.looks,
    });
  }
  return flags;
}

const LAYERS = [
  { slot: "outerwear", many: "Outerwear", none: "No outerwear", piece: "an outer layer", level: "warning" },
  { slot: "accessory", many: "Accessories", none: "No accessories", piece: "an accessory", level: "note" },
] as const;

function layers(looks: readonly RangeLook[], summary: RangeSummary): RangeFlag[] {
  if (summary.filledLooks < MIN_LOOKS_FOR_BALANCE) return [];
  const filled = looks.flatMap((look, index) => (isEmptyLook(look) ? [] : [index + 1]));
  const flags: RangeFlag[] = [];
  for (const layer of LAYERS) {
    const used = summary.slots[layer.slot].looks;
    const without = filled.filter((no) => !used.includes(no));
    if (without.length === 0) continue;
    if (used.length === 0) {
      flags.push({
        id: `layer-none:${layer.slot}`,
        area: "gaps",
        level: layer.level,
        message: layer.none,
        detail: `None of the looks has ${layer.piece}. Add one where it fits the story, or leave it out on purpose.`,
        looks: without,
      });
      continue;
    }
    const one = SLOT_LABELS[layer.slot].toLowerCase();
    const has = (nos: number[]) => (nos.length === 1 ? "has" : "have");
    // Most looks have it: name the gaps (the mockup's phrase). Few do: name where it is.
    const few = used.length < without.length;
    flags.push({
      id: lookId(`layer-gap:${layer.slot}`, without),
      area: "gaps",
      level: layer.level,
      message: few ? `${layer.many} only in ${lookList(used)}` : `No ${one} in ${lookList(without)}`,
      detail: few
        ? `Only ${lookList(used)} ${has(used)} ${layer.piece}. Add one to more looks if it is part of the story, or keep it as an accent.`
        : `${looksAre(without, "has", "have")} no ${one} while ${lookList(used)} ${has(used)} one. Add one, or keep ${without.length === 1 ? "it as it is" : "them as they are"} on purpose.`,
      looks: without,
    });
  }
  return flags;
}

function missingData(summary: RangeSummary): RangeFlag[] {
  const fields = [
    { key: "length", area: "silhouette", fix: "Set the length", counts: "the length balance" },
    { key: "color", area: "color", fix: "Pick a palette color", counts: "the color balance" },
    { key: "fabric", area: "fabric", fix: "Pick a fabric from your materials", counts: "the fabric spread" },
  ] as const;
  return fields.flatMap(({ key, area, fix, counts }) => {
    const { count, looks } = summary.missing[key];
    if (count === 0) return [];
    return [
      {
        id: lookId(`missing:${key}`, looks),
        area,
        level: "note" as const,
        message: `${counted(count, "piece has", "pieces have")} no ${key} yet`,
        detail: `${fix} for ${count === 1 ? "the piece" : "the pieces"} in ${lookList(looks)} so ${counts} counts ${count === 1 ? "it" : "them"}.`,
        looks,
      },
    ];
  });
}

/**
 * Every rule-based flag for the looks: warnings first (empty looks, silhouette, color,
 * layers), then notes. Pass a summary already made for the same looks to skip counting
 * again, or the materials to name linked fabrics.
 */
export function rangeChecks(
  looks: readonly RangeLook[],
  options: { summary?: RangeSummary; materials?: readonly FabricSource[] } = {},
): RangeFlag[] {
  const summary = options.summary ?? summarizeRange(looks, { materials: options.materials });
  const flags = [
    ...emptyLooks(looks, summary),
    ...silhouette(summary),
    ...colorBalance(summary),
    ...layers(looks, summary),
    ...missingData(summary),
  ];
  return [...flags.filter((flag) => flag.level === "warning"), ...flags.filter((flag) => flag.level === "note")];
}

/**
 * The strip's warnings by column (RangePlanner.dc.html:55-59): silhouette under Lengths,
 * color under Colors, gaps under Pieces.
 */
export function stripFlags(flags: readonly RangeFlag[]): Record<"lengths" | "colors" | "pieces", RangeFlag[]> {
  const warnings = flags.filter((flag) => flag.level === "warning");
  return {
    lengths: warnings.filter((flag) => flag.area === "silhouette"),
    colors: warnings.filter((flag) => flag.area === "color"),
    pieces: warnings.filter((flag) => flag.area === "gaps"),
  };
}

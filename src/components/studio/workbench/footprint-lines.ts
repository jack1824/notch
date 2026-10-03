import type { ProjectFootprint } from "@/lib/store/edits-delete";

// "Delete project": what goes with it, as the confirm lists it (docs/plans/round3/m6.md, B2.1),
// one sentence per thing that applies, from WorkbenchProjectView.footprint.

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "a, b and c". */
export function joinAnd(parts: readonly string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

export function footprintLines(footprint: ProjectFootprint, publicPath: string): string[] {
  const lines: string[] = [];
  const { stages, pictures, techPack, madeFrom, tools, kept, published } = footprint;
  if (stages > 0) {
    lines.push(stages === 1 ? "Its 1 stage, with its text and checklist." : `Its ${stages} stages, with their text and checklists.`);
  }
  if (pictures > 0) {
    lines.push(
      pictures === 1
        ? "1 picture or reference comes out of it. It stays in your Swatchbook."
        : `${pictures} pictures and references come out of it. They stay in your Swatchbook.`,
    );
  }
  if (techPack) lines.push("Its tech pack.");
  if (madeFrom > 0) lines.push(madeFrom === 1 ? "1 motion ad and its video." : `${madeFrom} motion ads and their videos.`);
  const work = [
    tools.repeats > 0 ? count(tools.repeats, "repeat", "repeats") : null,
    tools.colorways > 0 ? count(tools.colorways, "colorway", "colorways") : null,
    tools.weaveDrafts > 0 ? count(tools.weaveDrafts, "weave draft", "weave drafts") : null,
    tools.craftDocs > 0 ? count(tools.craftDocs, "craft study", "craft studies") : null,
    tools.rangePlan ? "the range plan" : null,
    tools.materials > 0 ? count(tools.materials, "material", "materials") : null,
    tools.fittings > 0 ? count(tools.fittings, "fitting", "fittings") : null,
  ].filter((part): part is string => part !== null);
  if (work.length > 0) lines.push(`Its work in the tools: ${joinAnd(work)}.`);
  const stay = [
    kept.samples > 0 ? count(kept.samples, "sample", "samples") : null,
    kept.printExports > 0 ? count(kept.printExports, "print export", "print exports") : null,
  ].filter((part): part is string => part !== null);
  if (stay.length > 0) {
    const one = stay.length === 1 && (kept.samples + kept.printExports === 1);
    lines.push(`${joinAnd(stay)} ${one ? "stays in its tool" : "stay in their tools"}, without this project.`);
  }
  if (published) lines.push(`Its portfolio page at ${publicPath} goes offline.`);
  return lines;
}

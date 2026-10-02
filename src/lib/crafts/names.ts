import { isUnfilled } from "./placeholders";
import type { Artisan } from "./types";

// "Artisans without recorded consent are never shown on public pages" (docs/BRANCH_AI_PLAN.md
// §4.5, line 132; docs/DATA_MODEL.md, craft_docs). Leaving them out of the artisans list is
// not enough when the student names them in the notes ("Ramesh carved the outline blocks"),
// so the publish checks (checks.ts) and the public view (view.ts) look for their names in
// every text that would show publicly.
//
// A name is found as whole words, ignoring case: the full name as written, the name without
// a leading honorific ("Shri", "Smt"), and the first name on its own, since notes often use
// only that. The first name is left out when a consented artisan's name or credit starts
// with the same word (two artisans called Ramesh), and when it is shorter than 3 letters.

const HONORIFICS = new Set(["shri", "sri", "shrimati", "smt", "mr", "mrs", "ms", "dr", "ustad"]);

/** One way an artisan without consent can be named. */
export interface HiddenName {
  /** Their place in the artisans list. */
  artisan: number;
  /** The words as the student wrote them in the artisan's name: "Ramesh Chhipa", "Ramesh". */
  name: string;
  pattern: RegExp;
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function wordPattern(words: readonly string[]): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])${words.map(escape).join("\\s+")}(?![\\p{L}\\p{N}])`, "iu");
}

const wordsOf = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** The names of the artisans without recorded consent, each way they can be written. */
export function hiddenNames(artisans: readonly Artisan[]): HiddenName[] {
  // First names a consented artisan goes by: the first word of their name and of their credit.
  const consentedFirst = new Set(
    artisans
      .filter((artisan) => artisan.consent)
      .flatMap((artisan) => [artisan.name, artisan.credit_as].filter((text) => !isUnfilled(text)).map((text) => wordsOf(text)[0] ?? "")),
  );
  const names: HiddenName[] = [];
  artisans.forEach((artisan, index) => {
    if (artisan.consent || isUnfilled(artisan.name)) return;
    const words = artisan.name.trim().split(/\s+/);
    let start = 0;
    while (start < words.length - 1 && HONORIFICS.has(words[start].toLowerCase().replace(/\.$/, ""))) start += 1;
    const core = words.slice(start);
    const forms = [words, core];
    const first = core[0];
    if (core.length > 1 && first.length >= 3 && !consentedFirst.has(first.toLowerCase())) forms.push([first]);
    const seen = new Set<string>();
    for (const form of forms) {
      const key = form.join(" ").toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      names.push({ artisan: index, name: form.join(" "), pattern: wordPattern(form) });
    }
  });
  return names;
}

/** The first hidden name a text uses, or null. */
export function hiddenNameIn(text: string | null | undefined, names: readonly HiddenName[]): HiddenName | null {
  if (!text) return null;
  return names.find((name) => name.pattern.test(text)) ?? null;
}

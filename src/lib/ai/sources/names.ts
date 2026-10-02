import { containsPhrase } from "./quotes";

// Names and links in model-written text (the spike of 2026-10-03, patch 04, for research):
// gpt-oss-120b suggested "the Chennai Handloom and Handicrafts Development Corporation" in a
// follow-up question, an organisation no passage and nothing of the student's named. A writer
// may name an organisation, workshop or business only when the data it was sent does; and it
// never writes a link (it never sees one). Heuristics, used by research_partner's check().

/** Whether text carries a link or a web address. */
export function hasLink(text: string): boolean {
  return /\bhttps?:\/\/|\bwww\.\S|\b[\w-]+\.(com|org|net|in|io|gov|edu)\/\S*/i.test(text);
}

const CONNECTORS = new Set(["of", "and", "for", "the", "de", "&"]);

/** Words that make a run of capitalised words the name of an organisation. */
const ORGANISATION =
  /\b(corporation|council|board|society|association|institute|institution|centre|center|museum|foundation|co-?operative|federation|trust|ministry|department|organi[sz]ation|agency|company|ltd|limited|university|college|school|library|gallery|collective|studios?|guild|union|commission|authority|bureau|emporium|academy|archives?|sangh|sangathan|samiti|mandal)\b/i;

function bare(word: string): string {
  return word.replace(/^[^\p{L}\p{N}&]+|[^\p{L}\p{N}'’]+$/gu, "").replace(/['’]s$/u, "");
}

function isCapitalised(word: string): boolean {
  return /^\p{Lu}/u.test(word) && /\p{L}/u.test(word);
}

/**
 * Runs of two or more capitalised words ("Chennai Handloom and Handicrafts Development
 * Corporation"), joined by lowercase connectors (of, and, for, the). A sentence's first word
 * starts a run only when the next word is capitalised too.
 */
export function capitalisedRuns(text: string): string[] {
  const runs: string[] = [];
  for (const sentence of text.split(/(?<=[.!?:;])\s+|\n+/)) {
    const words = sentence.split(/\s+/).map(bare).filter(Boolean);
    let current: string[] = [];
    let caps = 0;
    const close = () => {
      while (current.length > 0 && CONNECTORS.has(current[current.length - 1].toLowerCase())) current.pop();
      if (caps >= 2) runs.push(current.join(" "));
      current = [];
      caps = 0;
    };
    words.forEach((word, index) => {
      if (isCapitalised(word)) {
        if (index === 0 && !isCapitalised(words[1] ?? "")) return;
        current.push(word);
        caps += 1;
      } else if (current.length > 0 && CONNECTORS.has(word.toLowerCase())) {
        current.push(word);
      } else {
        close();
      }
    });
    close();
  }
  return [...new Set(runs)];
}

/**
 * Generic words a label or a sentence may capitalise ("Archive Collections", "Natural Dyes"):
 * a run made only of these is not anyone's name.
 */
const COMMON_WORDS = new Set(
  (
    "archive archives collection collections museum museums record records source sources process processes technique techniques " +
    "history histories design designs textile textiles craft crafts national international traditional modern contemporary natural " +
    "dye dyes colour color colours colors pattern patterns motif motifs print prints printing block blocks object objects image images " +
    "paper papers book books reading materials material resources resource references reference research study studies library " +
    "libraries gallery galleries centre center department school college university institute board council society trust union " +
    "fashion clothing garment garments workwear embroidery weaving woven silk cotton sari saris saree sarees shawl shawls cloth " +
    "india indian south north east west the and of for in on"
  ).split(" "),
);

/**
 * Names in a text the data never gave: runs of capitalised words that name an organisation
 * (Corporation, Council, Museum, Cooperative...) or run to three words or more, have at least
 * one word that is not generic (so "Archive Collections" is a label, "Chennai Handloom and
 * Handicrafts Development Corporation" a name), and are not in `known` (the passages, the
 * resources, the student's material and the question).
 */
export function inventedNames(text: string, known: string): string[] {
  return capitalisedRuns(text).filter((run) => {
    const words = run.split(" ").filter((word) => !CONNECTORS.has(word.toLowerCase()));
    if (!ORGANISATION.test(run) && words.length < 3) return false;
    if (words.every((word) => COMMON_WORDS.has(word.toLowerCase().replace(/['’]/g, "")))) return false;
    return !containsPhrase(known, run);
  });
}

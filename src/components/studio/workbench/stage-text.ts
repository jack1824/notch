// A stage's text as the Workbench shows it: the student's own words, with the blocks the
// Assistant added ("Add to stage notes", ProjectStage.assistant_notes) marked apart, so its
// text is never taken for hers. A recorded block counts while it is still in the text word
// for word; once she edits it, it is hers.

export interface TextSegment {
  text: string;
  /** Added by the Assistant and not changed since. */
  assistant: boolean;
}

/** The text as stored (setStageBody): line ends normalised, ends trimmed. */
export function cleanStageText(text: string): string {
  return text.replace(/\r\n?/g, "\n").trim();
}

/** The paragraphs of a block of text, split on blank lines. */
export function paragraphsOf(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);
}

/** The body cut into the student's text and the Assistant's blocks, in order. */
export function noteSegments(body: string, assistantNotes: readonly string[]): TextSegment[] {
  const ranges: { start: number; end: number }[] = [];
  for (const note of assistantNotes) {
    const block = note.trim();
    if (!block) continue;
    // The first place this block appears that no earlier block already took.
    let from = 0;
    for (;;) {
      const start = body.indexOf(block, from);
      if (start < 0) break;
      const end = start + block.length;
      if (!ranges.some((range) => start < range.end && end > range.start)) {
        ranges.push({ start, end });
        break;
      }
      from = start + 1;
    }
  }
  ranges.sort((a, b) => a.start - b.start);
  const segments: TextSegment[] = [];
  let at = 0;
  const own = (text: string) => {
    if (text.trim()) segments.push({ text: text.trim(), assistant: false });
  };
  for (const range of ranges) {
    own(body.slice(at, range.start));
    segments.push({ text: body.slice(range.start, range.end), assistant: true });
    at = range.end;
  }
  own(body.slice(at));
  return segments;
}

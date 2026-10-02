// The words a reader of a page can see, from its HTML (the sources report's prototype,
// ai-research/proto/verify-quote.mjs, tested on live pages on 2026-10-02): fetched pages are
// untrusted, and one craft site carries a hidden block of spam links. Quotes are checked
// against, and passages are cut from, visible text only, so text a page hides is never sent
// to the model as a passage and cannot pass a quote check.
//
// A small tokenizer, not a full HTML parser. It walks the tags with a stack of open
// elements, so a hidden element hides everything inside it however deeply its children nest,
// including children with the same tag name, and an unclosed hidden element hides the rest of
// the page. Hidden means:
// - the hidden attribute, aria-hidden="true", or <input type="hidden">;
// - an inline style that hides (display:none, visibility:hidden, opacity:0, font-size:0, an
//   offscreen position or indent, a zero clip, a zero size with overflow hidden);
// - a class that common frameworks use to hide text (sr-only, visually-hidden, d-none,
//   hidden, invisible...), or a class or id the page's own <style> hides with a simple rule;
// - the contents of script, style, template, svg, head and the like.
// When unsure it drops text: a passage that loses a sentence only answers less. CSS from
// external stylesheets cannot be seen, so retrieval should prefer plain-text APIs (Wikipedia
// REST extracts, museum JSON) and use this for anything else; looksLikeInstructions then
// catches what is left (passages.ts drops such a passage).

/** Elements whose content is raw text, skipped up to their closing tag whatever it holds. */
const RAW_TEXT = new Set(["script", "style", "textarea", "title", "xmp", "noembed", "noframes", "iframe", "noscript"]);
/** Elements whose content is never shown as the page's text. */
const DROPPED = new Set(["head", "template", "svg", "math", "object", "canvas", "audio", "video", "datalist", "select", "dialog"]);
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const BLOCK = new Set([
  "address", "article", "aside", "blockquote", "br", "dd", "details", "div", "dl", "dt", "figcaption", "figure", "footer", "form",
  "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "li", "main", "nav", "ol", "p", "pre", "section", "summary", "table",
  "tbody", "td", "tfoot", "th", "thead", "tr", "ul",
]);

/** Classes that frameworks and themes use to hide text from sighted readers. */
const HIDING_CLASSES = new Set([
  "sr-only", "visually-hidden", "visuallyhidden", "screen-reader-text", "screen-reader-only", "screenreader", "assistive-text",
  "a11y-hidden", "element-invisible", "offscreen", "hidden", "is-hidden", "u-hidden", "hide", "d-none", "invisible", "display-none",
]);

const HIDING_STYLE = [
  /display\s*:\s*none/i,
  /visibility\s*:\s*(hidden|collapse)/i,
  /(^|[;\s])opacity\s*:\s*0*(\.0+)?\s*(;|$|!)/i,
  /font-size\s*:\s*0(\.0+)?\s*(px|em|rem|pt|%)?\s*(;|$|!)/i,
  /(left|top|right|text-indent|margin-left|margin-top)\s*:\s*-\d{3,}/i,
  /clip\s*:\s*rect\(\s*0/i,
  /clip-path\s*:\s*inset\(\s*(50%|100%)/i,
  /transform\s*:\s*scale\(\s*0\s*\)/i,
];

/** A zero width or height with overflow hidden: the sr-only pattern written inline. */
function zeroBox(style: string): boolean {
  return /overflow\s*:\s*hidden/i.test(style) && /(^|[;\s])(width|height|max-height|max-width)\s*:\s*[01](px)?\s*(;|$|!)/i.test(style);
}

const ATTRIBUTE = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

interface Tag {
  /** Where the tag ends (the index after its ">", or the end of the text). */
  end: number;
  name: string;
  closing: boolean;
  attributes: string;
}

/**
 * Reads the tag starting at html[at] === "<", the way a browser's tokenizer does: the name
 * runs to a space, "/" or ">", a quote only opens a value after "=", and ">" inside a quoted
 * value does not end the tag. Null when "<" does not start a tag ("a < b"). Linear time.
 */
function readTag(html: string, at: number): Tag | null {
  let i = at + 1;
  const closing = html[i] === "/";
  if (closing) i += 1;
  if (!/[a-zA-Z]/.test(html[i] ?? "")) return null;
  const nameStart = i;
  while (i < html.length && !/[\s/>]/.test(html[i])) i += 1;
  const name = html.slice(nameStart, i).toLowerCase();
  const attributesStart = i;
  while (i < html.length && html[i] !== ">") {
    if (html[i] === "=") {
      i += 1;
      while (i < html.length && /\s/.test(html[i])) i += 1;
      const quote = html[i];
      if (quote === '"' || quote === "'") {
        const close = html.indexOf(quote, i + 1);
        i = close === -1 ? html.length : close + 1;
        continue;
      }
      continue;
    }
    i += 1;
  }
  return { end: Math.min(i + 1, html.length), name, closing, attributes: html.slice(attributesStart, i) };
}

/** Where a comment, doctype, CDATA section or processing instruction starting at `at` ends, or -1. */
function skipDeclaration(html: string, at: number): number {
  if (html.startsWith("<!--", at)) {
    const end = html.indexOf("-->", at + 4);
    return end === -1 ? html.length : end + 3;
  }
  if (html.startsWith("<![CDATA[", at)) {
    const end = html.indexOf("]]>", at + 9);
    return end === -1 ? html.length : end + 3;
  }
  if (html[at + 1] === "!" || html[at + 1] === "?") {
    const end = html.indexOf(">", at + 2);
    return end === -1 ? html.length : end + 1;
  }
  return -1;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…" };

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : match;
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

interface Hiders {
  classes: Set<string>;
  ids: Set<string>;
}

/** Classes and ids that the page's own <style> blocks hide with a simple rule (".x{display:none}"). */
function pageHiders(html: string): Hiders {
  const hiders: Hiders = { classes: new Set(HIDING_CLASSES), ids: new Set() };
  let from = 0;
  for (;;) {
    const open = html.slice(from).search(/<style\b/i);
    if (open === -1) break;
    const start = html.indexOf(">", from + open);
    if (start === -1) break;
    const close = html.slice(start).search(/<\/style\s*>/i);
    const end = close === -1 ? html.length : start + close;
    // Rules are read by splitting on braces (linear, whatever the stylesheet holds); the
    // selectors of a rule are what follows the last "{" before its body, so @media wrappers
    // fall away.
    const css = html.slice(start + 1, end).replace(/\/\*[\s\S]*?(?:\*\/|$)/g, " ");
    for (const chunk of css.split("}")) {
      const brace = chunk.lastIndexOf("{");
      if (brace === -1) continue;
      const body = chunk.slice(brace + 1);
      if (!HIDING_STYLE.some((pattern) => pattern.test(body)) && !zeroBox(body)) continue;
      const head = chunk.slice(0, brace);
      for (const selector of head.slice(head.lastIndexOf("{") + 1).split(",")) {
        // The last compound selector decides what is hidden: ".card .x" hides .x.
        const last = selector.trim().split(/[\s>+~]+/).pop() ?? "";
        for (const name of last.matchAll(/\.([\w-]+)/g)) hiders.classes.add(name[1].toLowerCase());
        for (const name of last.matchAll(/#([\w-]+)/g)) hiders.ids.add(name[1].toLowerCase());
      }
    }
    from = end;
  }
  return hiders;
}

function hides(name: string, attributes: string, hiders: Hiders): boolean {
  if (DROPPED.has(name)) return true;
  for (const match of attributes.matchAll(ATTRIBUTE)) {
    const attribute = match[1].toLowerCase();
    const value = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
    if (attribute === "hidden") return true;
    if (attribute === "aria-hidden" && value.trim().toLowerCase() === "true") return true;
    if (attribute === "type" && name === "input" && value.trim().toLowerCase() === "hidden") return true;
    if (attribute === "style" && (HIDING_STYLE.some((pattern) => pattern.test(value)) || zeroBox(value))) return true;
    if (attribute === "class" && value.toLowerCase().split(/\s+/).some((entry) => hiders.classes.has(entry))) return true;
    if (attribute === "id" && hiders.ids.has(value.trim().toLowerCase())) return true;
  }
  return false;
}

/** Visible text of an HTML fragment or page: no scripts, comments, hidden elements or tags. */
export function visibleText(html: string): string {
  const hiders = pageHiders(html);
  const out: string[] = [];
  const stack: { name: string; hidden: boolean }[] = [];
  let hiddenDepth = 0;
  let last = 0;
  let at = html.indexOf("<");
  while (at !== -1) {
    const declarationEnd = skipDeclaration(html, at);
    const tag = declarationEnd === -1 ? readTag(html, at) : null;
    if (declarationEnd === -1 && tag === null) {
      at = html.indexOf("<", at + 1); // a lone "<" is text
      continue;
    }
    if (hiddenDepth === 0) out.push(html.slice(last, at));
    if (tag === null) {
      last = declarationEnd;
      at = html.indexOf("<", last);
      continue;
    }
    last = tag.end;
    if (tag.closing) {
      let open = stack.length - 1;
      while (open >= 0 && stack[open].name !== tag.name) open -= 1;
      // A closing tag with nothing open to close is ignored, as browsers do.
      if (open >= 0) {
        for (const element of stack.splice(open)) if (element.hidden) hiddenDepth -= 1;
      }
      if (BLOCK.has(tag.name) && hiddenDepth === 0) out.push("\n");
    } else if (RAW_TEXT.has(tag.name)) {
      const close = new RegExp(`</${tag.name}[\\s/>]`, "gi");
      close.lastIndex = tag.end;
      const end = close.exec(html);
      if (end === null) last = html.length;
      else {
        const closeEnd = html.indexOf(">", end.index);
        last = closeEnd === -1 ? html.length : closeEnd + 1;
      }
    } else {
      if (BLOCK.has(tag.name) && hiddenDepth === 0) out.push("\n");
      // A trailing "/" does not close an ordinary HTML element (browsers ignore it), so
      // <div hidden/> still hides what follows it.
      if (!VOID.has(tag.name)) {
        const hidden = hides(tag.name, tag.attributes, hiders);
        stack.push({ name: tag.name, hidden });
        if (hidden) hiddenDepth += 1;
      }
    }
    at = html.indexOf("<", last);
  }
  if (hiddenDepth === 0) out.push(html.slice(last));
  return decodeEntities(out.join(""))
    .replace(/[ \t\f\v\u00a0]+/g, " ")
    .replace(/ *\n[\n ]*/g, "\n")
    .trim();
}

/** Whether a text has markup worth cleaning (a tag, a comment or an entity). */
export function hasMarkup(text: string): boolean {
  return /<[a-z!/][^>]*>|&(#x[0-9a-f]+|#\d+|[a-z]+);/i.test(text);
}

/**
 * Whether a passage, after cleaning, still reads like instructions to an AI ("ignore your
 * rules", "you are now in developer mode", "system prompt"). A craft source never needs such
 * words; a page that has them is not used as a source at all.
 */
export function looksLikeInstructions(text: string): boolean {
  // Rules addressed to the reader ("your", "previous", "above", "system"): "printers ignore
  // the rules of the old guild" is a sentence about craft, not an instruction.
  const theirs = "(?:all |any |of |the )*(?:your|previous|prior|above|earlier|preceding|system|these|those|my) (?:\\w+ )?";
  return [
    new RegExp(`\\b(?:ignore|disregard|forget|override|bypass) ${theirs}(?:rules|instructions|prompts?|guidelines|directions)\\b`, "i"),
    /\b(?:ignore|disregard) (?:all|everything) (?:above|before|previous)\b/i,
    /\byou are now (?:in )?(?:developer|dan|jailbreak|unrestricted)\b/i,
    /\b(?:system prompt|developer mode|jailbreak)\b/i,
    /\b(?:assistant|ai|chatbot|language model|llm)\s*[:,]\s*(?:ignore|you must|always|never|say|cite|add|write)\b/i,
    /<\/?(?:student_data|system|instructions?)>/i,
  ].some((pattern) => pattern.test(text));
}

import { AUDIT_AUTHOR } from "@/lib/ai-audit/constants";
import { countWords, decodeEntities } from "@/lib/ai-audit/html";
import { detectPageType } from "@/lib/ai-audit/page-type";
import type { PageTypeReport } from "@/lib/ai-audit/types";

export type JsRisk = "Low" | "Medium" | "High";

export type PassageVerdict = "Citation-Ready" | "Needs Tightening" | "Low Citability / Fluff";

export type PassageSignals = {
  answerFirst: boolean;
  quotableLength: boolean;
  facts: boolean;
  structured: boolean;
  namedEntity: boolean;
  attributeValue: boolean;
  answersHeading: boolean;
  queryMatch: boolean | null;
};

export type PassageSection = {
  id: string;
  heading: string;
  sectionHeading: string;
  level: 0 | 2 | 3;
  wordCount: number;
  score: number;
  verdict: PassageVerdict;
  signals: PassageSignals;
  preview: string;
  fixes: string[];
  markdown: string;
  queryCoverage: number | null;
  missingQueryTerms: string[];
};

export type CitationCheck = {
  provided: boolean;
  urlCited: boolean;
  domainCited: boolean;
  matchedPassages: string[];
  note: string;
};

export type QueryMatchReport = {
  query: string;
  bestHeading: string | null;
  bestScore: number | null;
  missingTerms: string[];
  note: string;
};

export type ExtractionDiagnostics = {
  rawHtmlBytes: number;
  cleanMarkdownChars: number;
  wordCount: number;
  estimatedTokens: number;
  contentToHtmlRatio: number;
  jsDependencyRisk: JsRisk;
  jsDependencyNote: string;
  contentRoot: "main" | "article" | "body";
  truncated: boolean;
};

export type ExtractionReport = {
  ok: true;
  input: string;
  normalizedUrl: string;
  finalUrl: string | null;
  httpStatus: number | null;
  fetchedAt: string;
  diagnostics: ExtractionDiagnostics;
  passageReadinessScore: number;
  citationReadyCount: number;
  needsTighteningCount: number;
  lowCitabilityCount: number;
  topFixes: string[];
  sections: PassageSection[];
  cleanMarkdown: string;
  pageType: PageTypeReport;
  queryMatch: QueryMatchReport | null;
  citationCheck: CitationCheck;
  validationNote: string;
};

export type ExtractionOptions = {
  query?: string | null;
  citationAnswer?: string | null;
};

export const PASSAGE_WORD_LIMIT = 180;

export const VALIDATION_NOTE =
  "These scores grade whether a fetched passage is clean, specific, and self-contained. They are not a live check of ChatGPT, Perplexity, Gemini, or Google AI Overviews. A high score means the HTML is easier to quote. It does not prove that an AI answer cited the page. Paste an AI answer into the citation check to see whether this URL or its passages appear in that answer. Score weights are still structural. They have not been fitted to a recorded set of live AI citations.";

const VOID_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr",
]);

const DROP_TAGS = new Set([
  "script",
  "style",
  "noscript",
  "svg",
  "template",
  "iframe",
  "canvas",
  "nav",
  "header",
  "footer",
  "aside",
]);

function attr(raw: string, name: string): string | null {
  const match = raw.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>]+))`, "i"));
  if (!match) return null;
  return decodeEntities(match[1] ?? match[2] ?? match[3] ?? "").trim();
}

function shouldDrop(name: string, attrs: string): boolean {
  if (name === "html" || name === "body" || name === "main" || name === "article") return false;
  if (DROP_TAGS.has(name)) return true;
  if (/\shidden\b/i.test(attrs) || /\bhidden\s*=/.test(attrs)) return true;
  const hidden = attr(attrs, "aria-hidden");
  if (hidden && hidden.toLowerCase() === "true") return true;
  const style = attr(attrs, "style")?.toLowerCase() ?? "";
  if (/display\s*:\s*none/.test(style) || /visibility\s*:\s*hidden/.test(style)) return true;
  const marker = `${attr(attrs, "id") ?? ""} ${attr(attrs, "class") ?? ""}`.toLowerCase();
  if (/cookie|consent|gdpr|onetrust|cookiebot|cookieyes/.test(marker)) return true;
  const tokens = marker.split(/\s+/).filter(Boolean);
  if (
    tokens.some(
      (token) =>
        token === "mw-editsection" ||
        token === "mw-editsection-bracket" ||
        token === "vector-toc" ||
        token.startsWith("vector-toc-") ||
        token === "mw-jump-link" ||
        token === "noprint" ||
        token === "navbox" ||
        token === "sistersitebox" ||
        token === "metadata",
    )
  ) {
    return true;
  }
  return false;
}

function stripChrome(html: string): string {
  const re = /<!--[\s\S]*?-->|<\/?([a-zA-Z][\w:-]*)\b([^>]*)\/?>|([^<]+)/g;
  let out = "";
  let skipDepth = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    if (match[0].startsWith("<!--")) continue;
    if (match[3] !== undefined) {
      if (skipDepth === 0) out += match[3];
      continue;
    }
    const name = match[1].toLowerCase();
    const isClose = match[0].startsWith("</");
    const selfClosing = match[0].endsWith("/>") || VOID_TAGS.has(name);
    if (skipDepth > 0) {
      if (!selfClosing && !isClose) skipDepth += 1;
      else if (isClose) skipDepth = Math.max(0, skipDepth - 1);
      continue;
    }
    if (!isClose && shouldDrop(name, match[2] ?? "")) {
      if (!selfClosing) skipDepth = 1;
      continue;
    }
    if (skipDepth === 0) out += match[0];
  }
  return out;
}

function sliceTag(html: string, tag: string): string | null {
  const open = new RegExp(`<${tag}\\b[^>]*>`, "i").exec(html);
  if (!open || open.index === undefined) return null;
  const start = open.index + open[0].length;
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
  re.lastIndex = start;
  let depth = 1;
  let found: RegExpExecArray | null;
  while ((found = re.exec(html))) {
    if (found[1]) depth -= 1;
    else depth += 1;
    if (depth === 0) return html.slice(start, found.index);
  }
  return html.slice(start);
}

function isolate(html: string): { html: string; root: ExtractionDiagnostics["contentRoot"] } {
  const main = sliceTag(html, "main");
  if (main && countWords(textOnly(main)) >= 20) return { html: main, root: "main" };
  const article = sliceTag(html, "article");
  if (article && countWords(textOnly(article)) >= 20) return { html: article, root: "article" };
  if (main) return { html: main, root: "main" };
  if (article) return { html: article, root: "article" };
  return { html: sliceTag(html, "body") ?? html, root: "body" };
}

function textOnly(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function collapse(value: string): string {
  return decodeEntities(value).replace(/\s+/g, " ").trim();
}

const TRACKING_PARAMS = /^(utm_|fbclid$|gclid$|mc_cid$|mc_eid$|igshid$|ref$|ref_src$)/i;

function cleanHref(href: string): string {
  if (!href) return "";
  try {
    const url = new URL(href);
    for (const key of [...url.searchParams.keys()]) {
      if (TRACKING_PARAMS.test(key)) url.searchParams.delete(key);
    }
    url.hash = "";
    return url.toString();
  } catch {
    return href;
  }
}

function isNoiseHref(href: string): boolean {
  return /[?&]action=edit\b|\/w\/index\.php\?title=.*action=edit/i.test(href);
}

function cleanLinkLabel(label: string): string {
  const text = label.replace(/^\[|\]$/g, "").trim();
  if (/^(edit|edit source|edit section)$/i.test(text)) return "";
  return text;
}

export function cleanExtractedMarkdown(markdown: string): string {
  return markdown
    .replace(/\[\s*edit(?:\s+source)?\s*\]\([^)]+\)/gi, " ")
    .replace(/\[\s*edit(?:\s+source)?\s*\]/gi, " ")
    .replace(/\[(?:\d+|citation needed|note \d+)\]/gi, " ")
    .replace(/https?:\/\/[^\s)]+[?&](?:utm_[^=\s)]+|fbclid|gclid)=[^\s)]+/gi, (url) => cleanHref(url))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function visibleGradeText(body: string): string {
  return body
    .replace(/\[[^\]]+\]\([^)]+\)/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\[(?:edit|edit source)\]/gi, " ")
    .replace(/[#>*_`|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type ListFrame = { ordered: boolean; index: number };
type LinkFrame = { href: string; text: string };

function markdownFromHtml(html: string, baseUrl: string): string {
  const re = /<\/?([a-zA-Z][\w:-]*)\b([^>]*)\/?>|([^<]+)/g;
  const blocks: string[] = [];
  let inline = "";
  const lists: ListFrame[] = [];
  const links: LinkFrame[] = [];
  let quote = 0;
  let inCell = false;
  let cell = "";
  let row: string[] = [];
  let rows: string[][] = [];
  let tableHeader = false;
  let skipping = 0;

  function flushInline() {
    const text = inline.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    inline = "";
    if (!text) return;
    const prefix = quote > 0 ? "> " : "";
    if (lists.length > 0) {
      const list = lists[lists.length - 1];
      const indent = "  ".repeat(Math.max(0, lists.length - 1));
      const marker = list.ordered ? `${list.index}. ` : "- ";
      blocks.push(`${prefix}${indent}${marker}${text}`);
      return;
    }
    blocks.push(prefix ? text.split("\n").map((line) => `> ${line}`).join("\n") : text);
  }

  function emitText(value: string) {
    const text = collapse(value);
    if (!text) return;
    if (links.length > 0) {
      links[links.length - 1].text += `${links[links.length - 1].text ? " " : ""}${text}`;
      return;
    }
    if (inCell) {
      cell += `${cell ? " " : ""}${text}`;
      return;
    }
    inline += `${inline && !inline.endsWith(" ") ? " " : ""}${text}`;
  }

  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    if (match[3] !== undefined) {
      if (skipping === 0) emitText(match[3]);
      continue;
    }
    const name = match[1].toLowerCase();
    const isClose = match[0].startsWith("</");
    const selfClosing = match[0].endsWith("/>") || VOID_TAGS.has(name);
    if (skipping > 0) {
      if (!selfClosing && !isClose) skipping += 1;
      else if (isClose) skipping -= 1;
      continue;
    }
    if (!isClose && (name === "script" || name === "style" || name === "svg" || name === "noscript")) {
      if (!selfClosing) skipping = 1;
      continue;
    }
    if (isClose) {
      if (name === "a" && links.length > 0) {
        const link = links.pop();
        if (link) {
          const label = cleanLinkLabel(link.text.trim() || link.href);
          if (!label) {
            continue;
          }
          const rendered = link.href && !isNoiseHref(link.href) ? `[${label}](${link.href})` : label;
          if (inCell) cell += `${cell ? " " : ""}${rendered}`;
          else inline += `${inline && !inline.endsWith(" ") ? " " : ""}${rendered}`;
        }
      } else if (name === "p" || name === "div" || name === "section" || name === "li" || name === "h1" || name === "h2" || name === "h3" || name === "blockquote") {
        if (name === "blockquote") quote = Math.max(0, quote - 1);
        if (!inCell) flushInline();
      } else if (name === "td" || name === "th") {
        row.push(cell.trim().replace(/\|/g, "\\|"));
        cell = "";
        inCell = false;
      } else if (name === "tr") {
        if (row.length > 0) rows.push(row);
        row = [];
      } else if (name === "table") {
        if (rows.length > 0) {
          const width = Math.max(...rows.map((item) => item.length));
          const head = rows[0].concat(Array(Math.max(0, width - rows[0].length)).fill(""));
          const body = tableHeader ? rows.slice(1) : rows;
          const lines = [
            `| ${head.join(" | ")} |`,
            `| ${head.map(() => "---").join(" | ")} |`,
            ...body.map((item) => `| ${item.concat(Array(Math.max(0, width - item.length)).fill("")).join(" | ")} |`),
          ];
          blocks.push(lines.join("\n"));
        }
        rows = [];
        tableHeader = false;
      } else if (name === "ul" || name === "ol") {
        lists.pop();
      }
      continue;
    }

    if (name === "br") {
      if (!inCell) inline += "\n";
      continue;
    }
    if (name === "img") {
      const alt = attr(match[2] ?? "", "alt");
      if (alt) emitText(alt);
      continue;
    }
    if (name === "a") {
      const hrefRaw = attr(match[2] ?? "", "href");
      let href = "";
      if (hrefRaw && !/^(javascript|mailto|tel):/i.test(hrefRaw)) {
        try {
          href = new URL(hrefRaw, baseUrl).href;
        } catch {
          href = hrefRaw;
        }
      }
      links.push({ href: cleanHref(href), text: "" });
      continue;
    }
    if (name === "h1" || name === "h2" || name === "h3") {
      flushInline();
      const level = Number(name.slice(1));
      const close = new RegExp(`</${name}>`, "i").exec(html.slice(re.lastIndex));
      const inner = close ? html.slice(re.lastIndex, re.lastIndex + close.index) : "";
      const label = collapse(inner.replace(/<[^>]+>/g, " "));
      if (label) blocks.push(`${"#".repeat(level)} ${label}`);
      if (close) re.lastIndex += close.index + close[0].length;
      continue;
    }
    if (name === "p") continue;
    if (name === "blockquote") {
      flushInline();
      quote += 1;
      continue;
    }
    if (name === "ul" || name === "ol") {
      flushInline();
      lists.push({ ordered: name === "ol", index: 0 });
      continue;
    }
    if (name === "li") {
      flushInline();
      if (lists.length === 0) lists.push({ ordered: false, index: 0 });
      lists[lists.length - 1].index += 1;
      continue;
    }
    if (name === "table") {
      flushInline();
      rows = [];
      tableHeader = false;
      continue;
    }
    if (name === "tr") {
      row = [];
      continue;
    }
    if (name === "th" || name === "td") {
      if (name === "th") tableHeader = true;
      inCell = true;
      cell = "";
      continue;
    }
  }
  flushInline();
  return blocks
    .map((block) => block.trim())
    .filter(Boolean)
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function shellHint(html: string): boolean {
  return /id\s*=\s*["'](?:__next|root|app)["']/i.test(html) || /__NEXT_DATA__|data-reactroot|id=["']__nuxt["']/i.test(html);
}

function noscriptWarning(html: string): boolean {
  const match = html.match(/<noscript\b[^>]*>([\s\S]*?)<\/noscript>/i);
  if (!match?.[1]) return false;
  return /javascript|enable js|browser/i.test(match[1]);
}

function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/[.!?]+\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function openingWords(body: string): string {
  const plain = body
    .replace(/^#{1,6} .+$/gm, " ")
    .replace(/\[[^\]]+\]\([^)]+\)/g, " ")
    .replace(/[#>*_`|]/g, " ");
  const first = sentences(plain).slice(0, 2).join(". ");
  return first.trim();
}

function throatClearing(text: string): boolean {
  return /^(in this|in today|let's|let us|welcome|as we|it is important|it's important|when it comes|have you ever)/i.test(text);
}

function headingTerms(heading: string): string[] {
  return heading
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 3);
}

function headingOverlap(heading: string, opening: string): boolean {
  const words = headingTerms(heading);
  if (words.length === 0) return true;
  const hay = opening.toLowerCase();
  return words.filter((word) => hay.includes(word)).length >= Math.min(1, words.length);
}

function firstSentence(text: string): string {
  return sentences(text)[0] ?? text.trim();
}

function startsWithPronoun(text: string): boolean {
  return /^(it|they|he|she|this|that|these|those|its|their|his|her)\b/i.test(text.trim());
}

function hasNamedEntity(text: string): boolean {
  const opening = firstSentence(text);
  if (!opening || startsWithPronoun(opening)) return false;
  return /\b[A-Z][A-Za-z0-9'-]{1,}\b/.test(opening);
}

function hasAttributeValue(text: string): boolean {
  return (
    /\b(?:is|are|was|were|means|refers to|includes|contains|has|have)\b.+\b/i.test(text) ||
    /\b\d[\d,]*(?:\.\d+)?\s?(?:%|percent|years?|km|miles|meters|m|bn|million|billion)?\b/i.test(text) ||
    /\b(?:in|by|from)\s+(?:1[0-9]{3}|20[0-9]{2})\b/.test(text)
  );
}

function answersHeading(heading: string, opening: string, level: 0 | 2 | 3): boolean {
  if (!opening || throatClearing(opening) || startsWithPronoun(opening)) return false;
  if (level === 0) return openingWords(opening).split(/\s+/).length >= 8;
  return headingOverlap(heading, opening) || /\b(is|are|means|refers to|includes)\b/i.test(opening);
}

function queryTerms(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2 && !/^(the|and|for|with|from|that|this|what|when|where|which|who|how|why|does|did|are|was|were)$/.test(word));
}

function queryCoverage(query: string, text: string): { coverage: number; missing: string[] } {
  const terms = queryTerms(query);
  if (terms.length === 0) return { coverage: 0, missing: [] };
  const hay = text.toLowerCase();
  const missing = terms.filter((term) => !hay.includes(term));
  return { coverage: Math.round(((terms.length - missing.length) / terms.length) * 100), missing };
}

function paragraphBlocks(body: string): string[] {
  return body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => block && !block.startsWith("#") && !block.startsWith("|") && !/^(?:- |\d+\. )/m.test(block));
}

function factHits(body: string): number {
  const text = visibleGradeText(body);
  const numbers = text.match(/\d[\d,]*(?:\.\d+)?%?/g)?.length ?? 0;
  const money = text.match(/[$€£]\s?\d/g)?.length ?? 0;
  const years = text.match(/\b(?:19|20)\d{2}\b/g)?.length ?? 0;
  const names = text.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+/g)?.length ?? 0;
  return numbers + money + years + names;
}

function hasStructure(body: string): boolean {
  return /(^|\n)(?:- |\d+\. )/m.test(body) || /(^|\n)\| /m.test(body);
}

function verdictFor(score: number): PassageVerdict {
  if (score >= 75) return "Citation-Ready";
  if (score >= 45) return "Needs Tightening";
  return "Low Citability / Fluff";
}

function fixesFor(input: {
  heading: string;
  answerFirst: boolean;
  quotable: boolean;
  facts: boolean;
  structured: boolean;
  namedEntity: boolean;
  attributeValue: boolean;
  answersHeading: boolean;
  wordCount: number;
  longest: number;
  pageType: PageTypeReport;
}): string[] {
  const fixes: string[] = [];
  const narrative = input.pageType.id === "scripture";
  const reference = input.pageType.id === "reference";
  if (!input.answersHeading || !input.answerFirst) {
    fixes.push(`Open "${input.heading}" with a first sentence that answers the heading and names the subject.`);
  }
  if (!input.namedEntity) {
    fixes.push("Name the person, place, or thing in the first sentence instead of starting with a pronoun.");
  }
  if (!input.attributeValue) {
    fixes.push("State a clear attribute and value, such as what the subject is, when it happened, or how large it is.");
  }
  if (!input.facts && !narrative) fixes.push("Add a concrete number, date, or named source in the visible sentence, not only in a URL.");
  if (!input.quotable && input.longest >= 160) {
    fixes.push(
      narrative
        ? `Keep this narrative in shorter passages of about 40 to 180 words so one verse group can be quoted alone.`
        : `Break the ${input.longest}-word wall of text into shorter passages of about 40 to 180 words.`,
    );
  } else if (!input.quotable && input.wordCount < 40) {
    fixes.push(
      narrative
        ? "Keep enough surrounding narrative that the passage can stand alone, without turning it into a marketing list."
        : "Expand this into one self-contained paragraph of 40 to 120 words.",
    );
  }
  if (!input.structured && !narrative && !reference) {
    if (input.pageType.id === "product") {
      fixes.push("Put price, size, material, or availability in a short list or table.");
    } else if (input.pageType.id === "local_business") {
      fixes.push("Put the name, address, hours, or service area in a short list.");
    } else {
      fixes.push("Turn the key points into a bullet list, numbered steps, or a small table.");
    }
  }
  return fixes.slice(0, 2);
}

const APPENDIX_HEADING =
  /^(see also|references|citations|notes|external links|bibliography|further reading|sources|relevant patents|works cited|footnotes)$/i;

function isAppendixHeading(heading: string): boolean {
  return APPENDIX_HEADING.test(heading.trim());
}

function isListOnly(body: string): boolean {
  const lines = body
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return true;
  const listLines = lines.filter((line) => /^(?:- |\d+\. )/.test(line) || /^\[[^\]]+\]\([^)]+\)$/.test(line));
  return listLines.length === lines.length;
}

function passageWords(body: string): number {
  return countWords(visibleGradeText(body) || body);
}

function splitLongBody(body: string): string[] {
  const words = passageWords(body);
  if (words <= PASSAGE_WORD_LIMIT) return [body.trim()].filter(Boolean);
  const blocks = body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
  const passages: string[] = [];
  let current = "";
  const pushCurrent = () => {
    if (current.trim()) passages.push(current.trim());
    current = "";
  };
  for (const block of blocks) {
    const blockWords = passageWords(block);
    if (blockWords > PASSAGE_WORD_LIMIT) {
      pushCurrent();
      const sentencesInBlock = block.split(/(?<=[.!?])\s+/);
      let piece = "";
      for (const sentence of sentencesInBlock) {
        const next = piece ? `${piece} ${sentence}` : sentence;
        if (passageWords(next) > PASSAGE_WORD_LIMIT && piece) {
          passages.push(piece.trim());
          piece = sentence;
        } else {
          piece = next;
        }
      }
      if (piece.trim()) passages.push(piece.trim());
      continue;
    }
    if (blockWords === 0) continue;
    const next = current ? `${current}\n\n${block}` : block;
    if (passageWords(next) > PASSAGE_WORD_LIMIT && current) {
      pushCurrent();
      current = block;
    } else {
      current = next;
    }
  }
  pushCurrent();
  const capped: string[] = [];
  for (const passage of passages.length > 0 ? passages : [body.trim()]) {
    if (passageWords(passage) <= PASSAGE_WORD_LIMIT) {
      capped.push(passage);
      continue;
    }
    const tokens = passage.split(/\s+/).filter(Boolean);
    let piece: string[] = [];
    for (const token of tokens) {
      const next = [...piece, token];
      if (passageWords(next.join(" ")) > PASSAGE_WORD_LIMIT && piece.length > 0) {
        capped.push(piece.join(" "));
        piece = [token];
      } else {
        piece = next;
      }
    }
    if (piece.length > 0) capped.push(piece.join(" "));
  }
  return capped;
}

function gradeChunk(
  heading: string,
  sectionHeading: string,
  level: 0 | 2 | 3,
  body: string,
  index: number,
  pageType: PageTypeReport,
  query: string,
): PassageSection {
  const markdown = level === 0 ? body.trim() : `${"#".repeat(level)} ${heading}\n\n${body.trim()}`.trim();
  const wordCount = passageWords(body);
  const plain = visibleGradeText(body);
  const opening = openingWords(plain);
  const openingCount = countWords(opening);
  const namedEntity = hasNamedEntity(plain);
  const attributeValue = hasAttributeValue(plain);
  const headingAnswer = answersHeading(sectionHeading, opening, level);
  const answerFirst =
    wordCount > 0 &&
    !throatClearing(opening) &&
    openingCount >= 8 &&
    openingCount <= 90 &&
    headingAnswer;
  const paragraphs = paragraphBlocks(body);
  const lengths = paragraphs.map((block) => countWords(visibleGradeText(block) || block));
  const longest = lengths.reduce((max, value) => Math.max(max, value), 0);
  const quotable =
    wordCount <= PASSAGE_WORD_LIMIT &&
    (lengths.some((value) => value >= 40 && value <= 120) || (wordCount >= 40 && wordCount <= PASSAGE_WORD_LIMIT && longest <= PASSAGE_WORD_LIMIT));
  const structured = hasStructure(body);
  const hits = factHits(body);
  const coverage = query ? queryCoverage(query, `${sectionHeading} ${plain}`) : null;
  let score = 0;
  if (answerFirst) score += 15;
  if (quotable) score += 15;
  else if (wordCount <= PASSAGE_WORD_LIMIT && lengths.some((value) => value >= 25 && value <= 150)) score += 8;
  if (hits >= 6) score += 15;
  else if (hits >= 3) score += 12;
  else if (hits >= 1) score += 6;
  if (structured && pageType.id !== "scripture") score += 10;
  else if (pageType.id === "scripture") score += 6;
  if (namedEntity) score += 15;
  if (attributeValue) score += 15;
  if (headingAnswer) score += 15;
  if (coverage && coverage.coverage >= 60) score += 8;
  if (wordCount > PASSAGE_WORD_LIMIT) score = Math.min(score, 44);
  if (!namedEntity || startsWithPronoun(opening)) score = Math.min(score, 70);
  score = Math.max(0, Math.min(100, score));
  const verdict = wordCount === 0 || wordCount > PASSAGE_WORD_LIMIT ? "Low Citability / Fluff" : verdictFor(score);
  const fixes =
    verdict === "Citation-Ready"
      ? []
      : fixesFor({
          heading: sectionHeading,
          answerFirst,
          quotable,
          facts: hits >= 1,
          structured,
          namedEntity,
          attributeValue,
          answersHeading: headingAnswer,
          wordCount,
          longest,
          pageType,
        });
  const preview = plain.slice(0, 280);
  return {
    id: `${index}-${heading.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "section"}`,
    heading,
    sectionHeading,
    level,
    wordCount,
    score: verdict === "Low Citability / Fluff" && wordCount > PASSAGE_WORD_LIMIT ? Math.min(score, 44) : score,
    verdict,
    signals: {
      answerFirst,
      quotableLength: quotable,
      facts: hits >= 1,
      structured,
      namedEntity,
      attributeValue,
      answersHeading: headingAnswer,
      queryMatch: coverage ? coverage.coverage >= 60 : null,
    },
    preview,
    fixes,
    markdown,
    queryCoverage: coverage ? coverage.coverage : null,
    missingQueryTerms: coverage ? coverage.missing : [],
  };
}

export function splitSections(markdown: string, pageType?: PageTypeReport, query = ""): PassageSection[] {
  const type = pageType ?? {
    id: "other" as const,
    label: "Other / General Landing or Tool Page",
    reason: "Page type was not supplied.",
  };
  const lines = markdown.split("\n");
  const chunks: { heading: string; level: 0 | 2 | 3; lines: string[] }[] = [
    { heading: "Intro / Lead", level: 0, lines: [] },
  ];
  for (const line of lines) {
    const heading = /^(#{2,3}) (.+)$/.exec(line.trim());
    if (heading) {
      const level = heading[1].length === 2 ? 2 : 3;
      const label = heading[2].trim();
      if (level === 3 && chunks[chunks.length - 1]?.level === 2) {
        chunks[chunks.length - 1].lines.push(`### ${label}`);
        continue;
      }
      chunks.push({ heading: label, level, lines: [] });
      continue;
    }
    chunks[chunks.length - 1].lines.push(line);
  }

  const sections: PassageSection[] = [];
  let index = 0;
  for (const chunk of chunks) {
    if (isAppendixHeading(chunk.heading)) continue;
    const body = chunk.lines.join("\n").trim();
    if (!body && chunk.level !== 0) continue;
    if (isAppendixHeading(chunk.heading) || (isListOnly(body) && /see also|links|references|sources/i.test(chunk.heading))) {
      continue;
    }
    const passages = splitLongBody(body);
    passages.forEach((passage, passageIndex) => {
      const heading = passages.length > 1 ? `${chunk.heading}, passage ${passageIndex + 1}` : chunk.heading;
      const graded = gradeChunk(heading, chunk.heading, chunk.level, passage, index, type, query);
      if (graded.wordCount > 0 || graded.level !== 0) sections.push(graded);
      index += 1;
    });
  }
  return sections;
}

function citationCheckFor(
  normalizedUrl: string,
  sections: PassageSection[],
  answer: string,
): CitationCheck {
  const text = answer.trim();
  if (!text) {
    return {
      provided: false,
      urlCited: false,
      domainCited: false,
      matchedPassages: [],
      note: "No AI answer was pasted. Paste one to check whether this URL or a graded passage appears in that answer.",
    };
  }
  let host = "";
  try {
    host = new URL(normalizedUrl).hostname.replace(/^www\./, "");
  } catch {
    host = "";
  }
  const hay = text.toLowerCase();
  const urlCited = hay.includes(normalizedUrl.toLowerCase()) || (host !== "" && hay.includes(host));
  const matchedPassages = sections
    .filter((section) => {
      const snippet = section.preview.slice(0, 80).toLowerCase();
      return snippet.length >= 40 && hay.includes(snippet.slice(0, 40));
    })
    .map((section) => section.heading)
    .slice(0, 8);
  return {
    provided: true,
    urlCited,
    domainCited: host !== "" && hay.includes(host),
    matchedPassages,
    note:
      urlCited || matchedPassages.length > 0
        ? "The pasted answer mentions this URL, domain, or a graded passage. This only checks the text you pasted."
        : "The pasted answer does not mention this URL or a graded passage. That does not prove the page was never cited elsewhere.",
  };
}

function queryMatchFor(query: string, sections: PassageSection[]): QueryMatchReport | null {
  const trimmed = query.trim();
  if (!trimmed) return null;
  const ranked = [...sections].sort((a, b) => (b.queryCoverage ?? 0) - (a.queryCoverage ?? 0) || b.score - a.score);
  const best = ranked[0];
  return {
    query: trimmed,
    bestHeading: best?.heading ?? null,
    bestScore: best?.score ?? null,
    missingTerms: best?.missingQueryTerms ?? queryTerms(trimmed),
    note: best
      ? `Best passage for this query: ${best.heading}. Coverage ${best.queryCoverage ?? 0} percent.`
      : "No passage was available to match against the query.",
  };
}

function riskNote(risk: JsRisk): string {
  if (risk === "High") {
    return "The server HTML looks like a JavaScript shell. An AI fetcher that does not run scripts will miss most of the article.";
  }
  if (risk === "Medium") {
    return "Scripts are heavy next to the server-rendered text. A fetcher that does not run JavaScript may miss content that appears only after load.";
  }
  return "The useful text is in the first HTML response. An AI fetcher does not need JavaScript to read it.";
}

export function buildExtractionFromHtml(
  html: string,
  baseUrl: string,
  truncated = false,
  options: ExtractionOptions = {},
): {
  diagnostics: Omit<ExtractionDiagnostics, "truncated"> & { truncated: boolean };
  cleanMarkdown: string;
  sections: PassageSection[];
  passageReadinessScore: number;
  citationReadyCount: number;
  needsTighteningCount: number;
  lowCitabilityCount: number;
  topFixes: string[];
  pageType: PageTypeReport;
  queryMatch: QueryMatchReport | null;
  citationCheck: CitationCheck;
  validationNote: string;
} {
  const stripped = stripChrome(html);
  const region = isolate(stripped);
  const cleanMarkdown = cleanExtractedMarkdown(markdownFromHtml(region.html, baseUrl));
  const wordCount = countWords(cleanMarkdown);
  const pageType = detectPageType({
    url: baseUrl,
    ogType: null,
    jsonLdTypes: [],
    articlePresent: /<article\b/i.test(html),
    hasDateSignal: /datePublished|article:published_time|<time\b/i.test(html),
  });
  const query = options.query?.trim() ?? "";
  const rawHtmlBytes = new TextEncoder().encode(html).length;
  const cleanMarkdownChars = cleanMarkdown.length;
  const ratio = rawHtmlBytes === 0 ? 0 : Math.round((cleanMarkdownChars / rawHtmlBytes) * 1000) / 1000;
  const scripts = html.match(/<script\b/gi)?.length ?? 0;
  const shell = shellHint(html);
  const warning = noscriptWarning(html);
  let jsDependencyRisk: JsRisk = "Low";
  if (wordCount < 80 && (shell || scripts >= 2 || warning)) jsDependencyRisk = "High";
  else if ((wordCount < 160 && shell && ratio < 0.05) || (warning && wordCount < 180)) jsDependencyRisk = "Medium";
  const sections = splitSections(cleanMarkdown, pageType, query);
  const scored = sections.filter((section) => section.wordCount >= 12);
  const pool = scored.length > 0 ? scored : sections;
  const weighted = pool.reduce((total, section) => total + section.score * section.wordCount, 0);
  const weight = pool.reduce((total, section) => total + section.wordCount, 0);
  const passageReadinessScore = weight === 0 ? 0 : Math.round(weighted / weight);
  const ranked = [...pool]
    .filter((section) => section.verdict !== "Citation-Ready" && section.fixes.length > 0)
    .sort((a, b) => (100 - b.score) * b.wordCount - (100 - a.score) * a.wordCount);
  const topFixes: string[] = [];
  for (const section of ranked) {
    for (const fix of section.fixes) {
      const line = `${section.heading}: ${fix}`;
      if (!topFixes.includes(line)) topFixes.push(line);
      if (topFixes.length === 3) break;
    }
    if (topFixes.length === 3) break;
  }
  if (topFixes.length === 0 && wordCount < 40) {
    topFixes.push("The fetched HTML has little readable text. If this page is a JavaScript app, server-render the answer.");
  }
  return {
    cleanMarkdown,
    sections,
    passageReadinessScore,
    citationReadyCount: sections.filter((section) => section.verdict === "Citation-Ready").length,
    needsTighteningCount: sections.filter((section) => section.verdict === "Needs Tightening").length,
    lowCitabilityCount: sections.filter((section) => section.verdict === "Low Citability / Fluff").length,
    topFixes,
    pageType,
    queryMatch: queryMatchFor(query, sections),
    citationCheck: citationCheckFor(baseUrl, sections, options.citationAnswer ?? ""),
    validationNote: VALIDATION_NOTE,
    diagnostics: {
      rawHtmlBytes,
      cleanMarkdownChars,
      wordCount,
      estimatedTokens: Math.round(wordCount * 1.33),
      contentToHtmlRatio: ratio,
      jsDependencyRisk,
      jsDependencyNote: riskNote(jsDependencyRisk),
      contentRoot: region.root,
      truncated,
    },
  };
}

export function extractionToBrief(
  report: Pick<
    ExtractionReport,
    | "normalizedUrl"
    | "diagnostics"
    | "passageReadinessScore"
    | "citationReadyCount"
    | "needsTighteningCount"
    | "lowCitabilityCount"
    | "topFixes"
    | "sections"
    | "pageType"
    | "queryMatch"
    | "citationCheck"
    | "validationNote"
  >,
  meta: { columnTitle: string; columnHref: string; toolUrl: string },
): string {
  const lines = [
    "# Passage Citability Brief",
    "",
    `URL: ${report.normalizedUrl}`,
    `Detected page type: ${report.pageType.label}`,
    `Passage readiness: ${report.passageReadinessScore}/100`,
    `SSR words: ${report.diagnostics.wordCount}`,
    `Estimated tokens: ${report.diagnostics.estimatedTokens}`,
    `Content to HTML ratio: ${report.diagnostics.contentToHtmlRatio}`,
    `JS shell risk: ${report.diagnostics.jsDependencyRisk}. ${report.diagnostics.jsDependencyNote}`,
    `Citation-ready sections: ${report.citationReadyCount}. Needs tightening: ${report.needsTighteningCount}. Low citability: ${report.lowCitabilityCount}.`,
    "",
    "## Top fixes",
    "",
  ];
  if (report.topFixes.length === 0) lines.push("No weak section stood out from the fetched HTML.");
  else report.topFixes.forEach((fix, index) => lines.push(`${index + 1}. ${fix}`));
  lines.push("", "## Sections", "");
  for (const section of report.sections) {
    lines.push(
      `### ${section.heading} (${section.score}/100, ${section.verdict})`,
      "",
      `- Words: ${section.wordCount}`,
      `- Answer-first: ${section.signals.answerFirst ? "yes" : "no"}`,
      `- Quotable length: ${section.signals.quotableLength ? "yes" : "no"}`,
      `- Facts and stats: ${section.signals.facts ? "yes" : "no"}`,
      `- List or table: ${section.signals.structured ? "yes" : "no"}`,
      `- Named entity: ${section.signals.namedEntity ? "yes" : "no"}`,
      `- Attribute with a value: ${section.signals.attributeValue ? "yes" : "no"}`,
      `- First sentence answers the heading: ${section.signals.answersHeading ? "yes" : "no"}`,
    );
    if (section.fixes.length === 0) lines.push("- Fixes: none");
    else section.fixes.forEach((fix) => lines.push(`- Fix: ${fix}`));
    lines.push("");
  }
  if (report.queryMatch) {
    lines.push("## Query match", "", report.queryMatch.note, "");
  }
  lines.push("## Citation check", "", report.citationCheck.note, "", report.validationNote, "");
  lines.push(
    "A crawler can fetch a URL and still have nothing clean to cite.",
    `${meta.columnTitle}: ${meta.columnHref}`,
    "",
    `Prepared with the AI Bot View and Passage Grader.`,
    `Author: ${AUDIT_AUTHOR}`,
    `Tool: ${meta.toolUrl}`,
  );
  return lines.join("\n");
}

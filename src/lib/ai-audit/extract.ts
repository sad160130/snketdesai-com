import { AUDIT_AUTHOR } from "@/lib/ai-audit/constants";
import { countWords, decodeEntities } from "@/lib/ai-audit/html";

export type JsRisk = "Low" | "Medium" | "High";

export type PassageVerdict = "Citation-Ready" | "Needs Tightening" | "Low Citability / Fluff";

export type PassageSignals = {
  answerFirst: boolean;
  quotableLength: boolean;
  facts: boolean;
  structured: boolean;
};

export type PassageSection = {
  id: string;
  heading: string;
  level: 0 | 2 | 3;
  wordCount: number;
  score: number;
  verdict: PassageVerdict;
  signals: PassageSignals;
  preview: string;
  fixes: string[];
  markdown: string;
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
};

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
  if (DROP_TAGS.has(name)) return true;
  if (/\shidden\b/i.test(attrs) || /\bhidden\s*=/.test(attrs)) return true;
  const hidden = attr(attrs, "aria-hidden");
  if (hidden && hidden.toLowerCase() === "true") return true;
  const style = attr(attrs, "style")?.toLowerCase() ?? "";
  if (/display\s*:\s*none/.test(style) || /visibility\s*:\s*hidden/.test(style)) return true;
  const marker = `${attr(attrs, "id") ?? ""} ${attr(attrs, "class") ?? ""}`.toLowerCase();
  if (/cookie|consent|gdpr|onetrust|cookiebot|cookieyes/.test(marker)) return true;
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
          const label = link.text.trim() || link.href;
          const rendered = link.href ? `[${label}](${link.href})` : label;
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
      links.push({ href, text: "" });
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

function headingOverlap(heading: string, opening: string): boolean {
  const words = heading
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 3);
  if (words.length === 0) return true;
  const hay = opening.toLowerCase();
  return words.filter((word) => hay.includes(word)).length >= Math.min(1, words.length);
}

function paragraphBlocks(body: string): string[] {
  return body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => block && !block.startsWith("#") && !block.startsWith("|") && !/^(?:- |\d+\. )/m.test(block));
}

function factHits(body: string): number {
  const numbers = body.match(/\d[\d,]*(?:\.\d+)?%?/g)?.length ?? 0;
  const money = body.match(/[$€£]\s?\d/g)?.length ?? 0;
  const years = body.match(/\b(?:19|20)\d{2}\b/g)?.length ?? 0;
  const links = body.match(/\]\(https?:\/\//g)?.length ?? 0;
  const names = body.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+/g)?.length ?? 0;
  return numbers + money + years + links + names;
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
  wordCount: number;
  longest: number;
}): string[] {
  const fixes: string[] = [];
  if (!input.answerFirst) {
    fixes.push(`Lead with a direct answer of about 40 words right under "${input.heading}".`);
  }
  if (!input.facts) fixes.push("Add a concrete number, date, or cited source.");
  if (!input.quotable && input.longest >= 160) {
    fixes.push(`Break the ${input.longest}-word wall of text into a concise list or two short blocks.`);
  } else if (!input.quotable && input.wordCount < 40) {
    fixes.push("Expand this into one self-contained paragraph of 40 to 120 words.");
  }
  if (!input.structured) fixes.push("Turn the key points into a bullet list, numbered steps, or a small table.");
  return fixes.slice(0, 2);
}

function gradeChunk(heading: string, level: 0 | 2 | 3, body: string, index: number): PassageSection {
  const markdown = level === 0 ? body.trim() : `${"#".repeat(level)} ${heading}\n\n${body.trim()}`.trim();
  const wordCount = countWords(markdown);
  const opening = openingWords(body);
  const openingCount = countWords(opening);
  const answerFirst =
    wordCount > 0 &&
    !throatClearing(opening) &&
    openingCount >= 8 &&
    openingCount <= 90 &&
    (level === 0 || headingOverlap(heading, opening) || /\b(is|are|means|refers|includes)\b/i.test(opening) || /\d/.test(opening));
  const paragraphs = paragraphBlocks(body);
  const lengths = paragraphs.map((block) => countWords(block));
  const longest = lengths.reduce((max, value) => Math.max(max, value), 0);
  const quotable = lengths.some((value) => value >= 40 && value <= 120) || (wordCount >= 40 && wordCount <= 120 && longest <= 120);
  const structured = hasStructure(body);
  let score = 0;
  if (answerFirst) score += 25;
  if (quotable) score += 25;
  else if (lengths.some((value) => value >= 25 && value <= 150)) score += 12;
  const hits = factHits(body);
  if (hits >= 6) score += 25;
  else if (hits >= 3) score += 20;
  else if (hits >= 1) score += 10;
  if (structured) score += 25;
  score = Math.max(0, Math.min(100, score));
  const verdict = wordCount === 0 ? "Low Citability / Fluff" : verdictFor(score);
  const fixes =
    verdict === "Citation-Ready"
      ? []
      : fixesFor({ heading, answerFirst, quotable, facts: hits >= 1, structured, wordCount, longest });
  const preview = body.replace(/\s+/g, " ").trim().slice(0, 280);
  return {
    id: `${index}-${heading.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "section"}`,
    heading,
    level,
    wordCount,
    score,
    verdict,
    signals: { answerFirst, quotableLength: quotable, facts: hits >= 1, structured },
    preview,
    fixes,
    markdown,
  };
}

export function splitSections(markdown: string): PassageSection[] {
  const lines = markdown.split("\n");
  const chunks: { heading: string; level: 0 | 2 | 3; lines: string[] }[] = [
    { heading: "Intro / Lead", level: 0, lines: [] },
  ];
  for (const line of lines) {
    const heading = /^(#{2,3}) (.+)$/.exec(line.trim());
    if (heading) {
      chunks.push({ heading: heading[2].trim(), level: heading[1].length === 2 ? 2 : 3, lines: [] });
      continue;
    }
    chunks[chunks.length - 1].lines.push(line);
  }
  return chunks
    .map((chunk, index) => gradeChunk(chunk.heading, chunk.level, chunk.lines.join("\n").trim(), index))
    .filter((section) => section.wordCount > 0 || section.level !== 0);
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

export function buildExtractionFromHtml(html: string, baseUrl: string, truncated = false): {
  diagnostics: Omit<ExtractionDiagnostics, "truncated"> & { truncated: boolean };
  cleanMarkdown: string;
  sections: PassageSection[];
  passageReadinessScore: number;
  citationReadyCount: number;
  needsTighteningCount: number;
  lowCitabilityCount: number;
  topFixes: string[];
} {
  const stripped = stripChrome(html);
  const region = isolate(stripped);
  const cleanMarkdown = markdownFromHtml(region.html, baseUrl);
  const wordCount = countWords(cleanMarkdown);
  const rawHtmlBytes = new TextEncoder().encode(html).length;
  const cleanMarkdownChars = cleanMarkdown.length;
  const ratio = rawHtmlBytes === 0 ? 0 : Math.round((cleanMarkdownChars / rawHtmlBytes) * 1000) / 1000;
  const scripts = html.match(/<script\b/gi)?.length ?? 0;
  const shell = shellHint(html);
  const warning = noscriptWarning(html);
  let jsDependencyRisk: JsRisk = "Low";
  if (wordCount < 80 && (shell || scripts >= 2 || warning)) jsDependencyRisk = "High";
  else if ((wordCount < 160 && shell && ratio < 0.05) || (warning && wordCount < 180)) jsDependencyRisk = "Medium";
  const sections = splitSections(cleanMarkdown);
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
  >,
  meta: { columnTitle: string; columnHref: string; toolUrl: string },
): string {
  const lines = [
    "# Passage Citability Brief",
    "",
    `URL: ${report.normalizedUrl}`,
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
    );
    if (section.fixes.length === 0) lines.push("- Fixes: none");
    else section.fixes.forEach((fix) => lines.push(`- Fix: ${fix}`));
    lines.push("");
  }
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

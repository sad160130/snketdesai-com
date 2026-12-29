import { detectPageType } from "@/lib/ai-audit/page-type";
import type { DirectiveReport, HtmlReport } from "@/lib/ai-audit/types";

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, body: string) => {
    const token = body.toLowerCase();
    if (token.startsWith("#x")) {
      const code = parseInt(token.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000
        ? String.fromCodePoint(code)
        : entity;
    }
    if (token.startsWith("#")) {
      const code = parseInt(token.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000
        ? String.fromCodePoint(code)
        : entity;
    }
    return NAMED_ENTITIES[token] ?? entity;
  });
}

export function looksLikeHtmlDocument(contentType: string | null, body: string): boolean {
  const sample = body.replace(/^\uFEFF/, "").slice(0, 1200).trimStart();
  if (/^<!doctype\s+html/i.test(sample) || /^<html[\s>]/i.test(sample)) return true;
  if (/<(?:html|head|body|main|article)\b/i.test(sample.slice(0, 4000))) {
    if (!contentType || /text\/html|application\/xhtml\+xml/i.test(contentType)) return true;
  }
  if (contentType && /text\/html|application\/xhtml\+xml/i.test(contentType)) {
    return /<(?:html|head|body|div|p|h1)\b/i.test(body.slice(0, 4000));
  }
  return false;
}

function stripComments(html: string): string {
  return html.replace(/<!--[\s\S]*?-->/g, " ");
}

function attr(tag: string, name: string): string | null {
  const match = tag.match(
    new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>]+))`, "i"),
  );
  if (!match) return null;
  return decodeEntities(match[1] ?? match[2] ?? match[3] ?? "").trim();
}

function readMeta(html: string, key: string, attribute: "name" | "property"): string | null {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const found = attr(tag, attribute);
    if (!found || found.toLowerCase() !== key.toLowerCase()) continue;
    const content = attr(tag, "content");
    return content ? content.replace(/\s+/g, " ").trim() : null;
  }
  return null;
}

export function readTitle(html: string): string | null {
  const match = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (!match?.[1]) return null;
  const text = decodeEntities(match[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  return text ? text.slice(0, 300) : null;
}

export function readCanonical(html: string): string | null {
  const tags = html.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const rel = attr(tag, "rel");
    if (!rel) continue;
    const parts = rel.toLowerCase().split(/\s+/);
    if (!parts.includes("canonical")) continue;
    const href = attr(tag, "href");
    return href ? href.slice(0, 2000) : null;
  }
  return null;
}

export function canonicalKey(input: string): string | null {
  try {
    const url = new URL(input);
    url.hash = "";
    url.hostname = url.hostname.toLowerCase();
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
    return url.toString();
  } catch {
    return null;
  }
}

export function canonicalMatchesFinal(canonical: string | null, finalUrl: string | null): boolean | null {
  if (!canonical || !finalUrl) return null;
  try {
    const resolved = new URL(canonical, finalUrl).toString();
    const left = canonicalKey(resolved);
    const right = canonicalKey(finalUrl);
    if (!left || !right) return false;
    return left === right;
  } catch {
    return false;
  }
}

function directiveTokens(value: string | null): string[] {
  if (!value) return [];
  return value
    .split(/[,;]/)
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
}

export function parseDirectives(
  xRobotsTag: string | null,
  metaRobots: string | null,
  metaGooglebot: string | null,
): DirectiveReport {
  const tokens = [
    ...directiveTokens(xRobotsTag),
    ...directiveTokens(metaRobots),
    ...directiveTokens(metaGooglebot),
  ];
  let maxSnippet: string | null = null;
  for (const token of tokens) {
    const match = token.match(/^max-snippet\s*:\s*(.+)$/);
    if (match?.[1]) maxSnippet = match[1].trim();
  }
  const has = (name: string) => tokens.some((token) => token === name || token.startsWith(`${name}:`));
  const none = has("none");
  return {
    noindex: has("noindex") || none,
    nosnippet: has("nosnippet") || maxSnippet === "0",
    noai: has("noai"),
    noimageai: has("noimageai"),
    maxSnippet,
  };
}

export function readPageMeta(html: string): {
  title: string | null;
  description: string | null;
  canonical: string | null;
  metaRobots: string | null;
  metaGooglebot: string | null;
  publishedTime: string | null;
  modifiedTime: string | null;
  ogType: string | null;
} {
  return {
    title: readTitle(html),
    description: readMeta(html, "description", "name"),
    canonical: readCanonical(html),
    metaRobots: readMeta(html, "robots", "name"),
    metaGooglebot: readMeta(html, "googlebot", "name"),
    publishedTime: readMeta(html, "article:published_time", "property"),
    modifiedTime: readMeta(html, "article:modified_time", "property"),
    ogType: readMeta(html, "og:type", "property"),
  };
}

function visibleDocument(html: string): string {
  return stripComments(html)
    .replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ")
    .replace(/<template\b[^>]*>[\s\S]*?<\/template>/gi, " ");
}

function dropTagBlocks(html: string, tag: string): string {
  return html.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, "gi"), " ");
}

function sliceNamed(html: string, tag: string): string | null {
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

/** Main article HTML, without nav, header, footer, or language sidebars. */
export function mainContentHtml(html: string): string {
  const visible = visibleDocument(html);
  const withoutChrome = ["nav", "header", "footer", "aside"].reduce(
    (current, tag) => dropTagBlocks(current, tag),
    visible,
  );
  const main = sliceNamed(withoutChrome, "main");
  if (main && countWords(textOf(main)) >= 20) return main;
  const article = sliceNamed(withoutChrome, "article");
  if (article && countWords(textOf(article)) >= 20) return article;
  return withoutChrome;
}

function textOf(fragment: string): string {
  return decodeEntities(fragment.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

export function countWords(text: string): number {
  if (!text) return 0;
  return text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

/** Numeric tokens in visible text. Commas and a trailing percent stay with the number. */
export function countNumbers(text: string): number {
  if (!text) return 0;
  return text.match(/\d[\d,]*(?:\.\d+)?%?/g)?.length ?? 0;
}

function headingTexts(html: string, tag: string): string[] {
  const matches = html.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "gi")) ?? [];
  return matches
    .map((item) => textOf(item.replace(new RegExp(`^<${tag}\\b[^>]*>|<\\/${tag}>$`, "gi"), "")))
    .filter(Boolean);
}

function shortType(value: string): string {
  const trimmed = value.trim();
  const cleaned = trimmed.replace(/^https?:\/\/schema\.org\//i, "");
  return cleaned.slice(0, 80);
}

type JsonFlags = {
  types: string[];
  author: boolean;
  datePublished: boolean;
  dateModified: boolean;
  publisher: boolean;
  sameAs: boolean;
};

function walkJson(node: unknown, flags: JsonFlags, depth: number): void {
  if (depth > 12 || node === null || node === undefined) return;
  if (Array.isArray(node)) {
    for (const item of node) walkJson(item, flags, depth + 1);
    return;
  }
  if (typeof node !== "object") return;
  const record = node as Record<string, unknown>;
  const typeValue = record["@type"];
  const typeList = Array.isArray(typeValue) ? typeValue : typeValue ? [typeValue] : [];
  for (const typeName of typeList) {
    if (typeof typeName !== "string" && typeof typeName !== "number") continue;
    const label = shortType(String(typeName));
    if (label && !flags.types.includes(label) && flags.types.length < 24) flags.types.push(label);
  }
  if (record.author !== undefined) flags.author = true;
  if (record.datePublished) flags.datePublished = true;
  if (record.dateModified) flags.dateModified = true;
  if (record.publisher !== undefined) flags.publisher = true;
  if (record.sameAs !== undefined) flags.sameAs = true;
  for (const value of Object.values(record)) walkJson(value, flags, depth + 1);
}

function extractJsonLd(html: string): { flags: JsonFlags; blocks: number; errors: number } {
  const flags: JsonFlags = {
    types: [],
    author: false,
    datePublished: false,
    dateModified: false,
    publisher: false,
    sameAs: false,
  };
  const pattern =
    /<script\b[^>]*type\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json')[^>]*>([\s\S]*?)<\/script>/gi;
  let blocks = 0;
  let errors = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html))) {
    blocks += 1;
    const raw = decodeEntities((match[1] ?? "").trim());
    if (!raw) continue;
    try {
      walkJson(JSON.parse(raw) as unknown, flags, 0);
    } catch {
      errors += 1;
    }
  }
  return { flags, blocks, errors };
}

function externalHosts(html: string, finalUrl: string): { hosts: string[]; count: number } {
  let pageHost = "";
  try {
    pageHost = new URL(finalUrl).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    pageHost = "";
  }
  const found = new Set<string>();
  const tags = html.match(/<a\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const href = attr(tag, "href");
    if (!href || href.startsWith("#") || /^(mailto|tel|javascript):/i.test(href)) continue;
    try {
      const url = new URL(href, finalUrl);
      if (url.protocol !== "http:" && url.protocol !== "https:") continue;
      const host = url.hostname.toLowerCase().replace(/^www\./, "");
      if (!host || host === pageHost) continue;
      found.add(host);
    } catch {
      continue;
    }
  }
  const hosts = [...found].sort();
  return { hosts: hosts.slice(0, 12), count: hosts.length };
}

export function analyzeHtml(html: string, finalUrl: string): HtmlReport {
  const source = stripComments(html);
  const visible = visibleDocument(source);
  const visibleText = textOf(visible);
  const wordCount = countWords(visibleText);
  const numberCount = countNumbers(visibleText);
  const h1Texts = headingTexts(visible, "h1").slice(0, 4).map((text) => text.slice(0, 180));
  const h2Count = headingTexts(visible, "h2").length;
  const h3Count = headingTexts(visible, "h3").length;
  const scriptCount = (source.match(/<script\b/gi) ?? []).length;
  const mainPresent = /<main\b/i.test(visible);
  const articlePresent = /<article\b/i.test(visible);
  const rootShell = /id\s*=\s*["'](?:root|app|__next)["']/i.test(source);
  const likelyJsShell = wordCount < 100 && (scriptCount >= 3 || rootShell);
  const title = readTitle(source) ?? "";
  const likelyChallenge =
    wordCount < 180 &&
    /just a moment|attention required|cf-browser-verification|access denied|request blocked|please enable javascript/i.test(
      `${title}\n${textOf(visible).slice(0, 500)}`,
    );

  const json = extractJsonLd(source);
  const content = mainContentHtml(source);
  const paragraphs = [...content.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((match) => countWords(textOf(match[1] ?? "")))
    .filter((count) => count > 0);
  const conciseParagraphCount = paragraphs.filter((count) => count >= 20 && count <= 80).length;
  const links = externalHosts(content, finalUrl);
  const meta = readPageMeta(source);
  const hasTimeElement = /<time\b/i.test(visible);
  const pageType = detectPageType({
    url: finalUrl,
    ogType: meta.ogType,
    jsonLdTypes: json.flags.types,
    articlePresent,
    hasDateSignal: Boolean(
      json.flags.datePublished || json.flags.dateModified || meta.publishedTime || meta.modifiedTime || hasTimeElement,
    ),
  });

  return {
    wordCount,
    mainPresent,
    articlePresent,
    h1Count: headingTexts(visible, "h1").length,
    h1Texts,
    h2Count,
    h3Count,
    likelyJsShell,
    likelyChallenge,
    scriptCount,
    ogType: meta.ogType,
    pageType,
    jsonLdTypes: json.flags.types,
    jsonLdBlocks: json.blocks,
    jsonLdParseErrors: json.errors,
    author: json.flags.author,
    datePublished: json.flags.datePublished,
    dateModified: json.flags.dateModified,
    publisher: json.flags.publisher,
    sameAs: json.flags.sameAs,
    listCount: (content.match(/<(?:ul|ol)\b/gi) ?? []).length,
    tableCount: (content.match(/<table\b/gi) ?? []).length,
    externalDomains: links.hosts,
    externalDomainCount: links.count,
    hasTimeElement,
    publishedTime: meta.publishedTime,
    modifiedTime: meta.modifiedTime,
    paragraphCount: paragraphs.length,
    conciseParagraphCount,
    numberCount,
  };
}

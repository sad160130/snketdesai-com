import { CRAWLERS } from "@/lib/ai-audit/crawlers";
import type { CrawlerCheck, CrawlerStatus, RuleSource } from "@/lib/ai-audit/types";

type Rule = { type: "allow" | "disallow"; path: string };
type Group = { agents: string[]; rules: Rule[] };

function stripComment(line: string): string {
  let quote: "'" | '"' | null = null;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quote) {
      if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (char === "#") return line.slice(0, i);
  }
  return line;
}

export function parseRobots(body: string): { groups: Group[]; sitemaps: string[] } {
  const groups: Group[] = [];
  const sitemaps: string[] = [];
  let current: Group | null = null;
  let seenRule = false;

  for (const rawLine of body.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = stripComment(rawLine).trim();
    if (!line) continue;
    const splitAt = line.indexOf(":");
    if (splitAt === -1) continue;
    const field = line.slice(0, splitAt).trim().toLowerCase();
    const value = line.slice(splitAt + 1).trim();

    if (field === "user-agent") {
      if (!value) continue;
      if (!current || seenRule) {
        current = { agents: [], rules: [] };
        groups.push(current);
        seenRule = false;
      }
      current.agents.push(value);
      continue;
    }

    if (field === "allow" || field === "disallow") {
      if (!current) continue;
      seenRule = true;
      if (value) current.rules.push({ type: field, path: value });
      continue;
    }

    if (field === "sitemap" && value) {
      sitemaps.push(value);
    }
  }

  return { groups, sitemaps: sitemaps.slice(0, 20) };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
}

function ruleMatches(pattern: string, pathname: string, search: string): boolean {
  if (!pattern) return false;
  const target = pattern.includes("?") ? `${pathname}${search}` : pathname;
  let expression = "";
  for (let i = 0; i < pattern.length; i += 1) {
    const char = pattern[i];
    if (char === "*") expression += ".*";
    else if (char === "$" && i === pattern.length - 1) expression += "$";
    else expression += escapeRegExp(char ?? "");
  }
  expression = `^(?:${expression})`;
  try {
    return new RegExp(expression).test(target);
  } catch {
    return false;
  }
}

function applicableRules(
  groups: Group[],
  token: string,
): { rules: Rule[]; source: RuleSource } {
  const needle = token.toLowerCase();
  let bestLength = 0;
  const explicit: Group[] = [];
  const wildcard: Group[] = [];

  for (const group of groups) {
    for (const agent of group.agents) {
      const name = agent.trim().toLowerCase();
      if (!name) continue;
      if (name === "*") {
        wildcard.push(group);
        continue;
      }
      if (name.length < 2) continue;
      if (needle === name || needle.startsWith(name)) {
        if (name.length > bestLength) {
          bestLength = name.length;
          explicit.length = 0;
          explicit.push(group);
        } else if (name.length === bestLength) {
          explicit.push(group);
        }
      }
    }
  }

  const chosen = explicit.length > 0 ? explicit : wildcard;
  if (chosen.length === 0) return { rules: [], source: "none" };
  const seen = new Set<Group>();
  const rules: Rule[] = [];
  for (const group of chosen) {
    if (seen.has(group)) continue;
    seen.add(group);
    rules.push(...group.rules);
  }
  return { rules, source: explicit.length > 0 ? "explicit" : "wildcard" };
}

function decide(rules: Rule[], pathname: string, search: string): Rule | null {
  let best: Rule | null = null;
  for (const rule of rules) {
    if (!ruleMatches(rule.path, pathname, search)) continue;
    if (!best) {
      best = rule;
      continue;
    }
    if (rule.path.length > best.path.length) {
      best = rule;
      continue;
    }
    if (rule.path.length === best.path.length && rule.type === "allow" && best.type === "disallow") {
      best = rule;
    }
  }
  return best;
}

function otherDisallows(rules: Rule[], winner: Rule | null): string[] {
  const paths: string[] = [];
  for (const rule of rules) {
    if (rule.type !== "disallow" || !rule.path) continue;
    if (winner && winner.path === rule.path) continue;
    if (!paths.includes(rule.path)) paths.push(rule.path);
  }
  return paths.slice(0, 3);
}

function classify(
  rules: Rule[],
  source: RuleSource,
  pathname: string,
  search: string,
): { status: CrawlerStatus; matchedRule: string } {
  if (source === "none") {
    return { status: "not_specified", matchedRule: "Not specified" };
  }

  const winner = decide(rules, pathname, search);
  const extras = otherDisallows(rules, winner);
  const extraNote = extras.length ? ` (also Disallow: ${extras.join(", Disallow: ")})` : "";

  if (winner?.type === "disallow") {
    return { status: "blocked", matchedRule: `Disallow: ${winner.path}` };
  }

  if (winner?.type === "allow") {
    if (extras.length > 0) {
      return { status: "restricted", matchedRule: `Allow: ${winner.path}${extraNote}` };
    }
    return { status: "allowed", matchedRule: `Allow: ${winner.path}` };
  }

  if (extras.length > 0) {
    const via = source === "wildcard" ? "Allowed via * on this path" : "Allowed on this path";
    return {
      status: "restricted",
      matchedRule: `${via} (also Disallow: ${extras.join(", Disallow: ")})`,
    };
  }

  if (source === "wildcard") {
    return { status: "allowed", matchedRule: "Allowed via *" };
  }
  return { status: "allowed", matchedRule: "Allowed (no disallow)" };
}

export function pathOf(url: URL): { pathname: string; search: string } {
  let pathname = url.pathname || "/";
  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    pathname = url.pathname || "/";
  }
  if (!pathname.startsWith("/")) pathname = `/${pathname}`;
  return { pathname, search: url.search };
}

export function evaluateCrawlers(body: string, pageUrl: URL): {
  sitemaps: string[];
  testedPath: string;
  bots: CrawlerCheck[];
} {
  const { groups, sitemaps } = parseRobots(body);
  const { pathname, search } = pathOf(pageUrl);
  const bots = CRAWLERS.map((crawler) => {
    const { rules, source } = applicableRules(groups, crawler.token);
    const outcome = classify(rules, source, pathname, search);
    return {
      token: crawler.token,
      label: crawler.label,
      category: crawler.category,
      status: outcome.status,
      matchedRule: outcome.matchedRule,
      source,
    };
  });

  return { sitemaps, testedPath: pathname, bots };
}

export function blankCrawlers(matchedRule: string): CrawlerCheck[] {
  return CRAWLERS.map((crawler) => ({
    token: crawler.token,
    label: crawler.label,
    category: crawler.category,
    status: "not_specified",
    matchedRule,
    source: "none",
  }));
}

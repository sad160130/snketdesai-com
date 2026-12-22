import { CRAWLERS } from "@/lib/ai-audit/crawlers";
import { AUDIT_AUTHOR } from "@/lib/ai-audit/constants";
import {
  isArticleSchemaType,
  isGeneralPageSchemaType,
  isHomepageEntityType,
} from "@/lib/ai-audit/page-type";
import type {
  AuditReport,
  CrawlerCategory,
  CrawlerCheck,
  CrawlerStatus,
  HtmlReport,
  LlmsFileReport,
  ScoreCategoryId,
} from "@/lib/ai-audit/types";

export type CompareWinner = "yours" | "competitor" | "tie";

export type GapImpact = "high" | "medium" | "low";

export type CategoryDelta = {
  id: "crawl" | "llms" | "extractability" | "entity" | "citability";
  label: string;
  yours: number;
  competitor: number;
  delta: number;
  leader: CompareWinner;
  /** True only when both sides were actually measured, so the delta is comparable. */
  measured: boolean;
  yourMeasured: boolean;
  competitorMeasured: boolean;
  /** Set when your side could not be measured, for example "HTTP 403" or "Fetch failed". */
  yourBlockReason?: string;
  /** Set when the competitor side could not be measured, for example "HTTP 403" or "Fetch failed". */
  competitorBlockReason?: string;
};

export type CrawlerDiff = {
  token: string;
  label: string;
  category: CrawlerCategory;
  yours: CrawlerCheck;
  competitor: CrawlerCheck;
  differs: boolean;
};

export type PriorityGap = {
  impact: GapImpact;
  leader: Exclude<CompareWinner, "tie">;
  title: string;
  detail: string;
};

export type ComparisonReport = {
  ok: true;
  yourAudit: AuditReport;
  competitorAudit: AuditReport;
  scoreDelta: number;
  winner: CompareWinner;
  verdict: string;
  categoryDeltas: CategoryDelta[];
  crawlerDiffs: CrawlerDiff[];
  priorityGaps: PriorityGap[];
};

const SEARCH_TOKENS = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Perplexity-User",
  "Claude-SearchBot",
  "Claude-User",
] as const;

type DraftGap = PriorityGap & { weight: number };

function leaderOf(delta: number): CompareWinner {
  if (delta > 0) return "yours";
  if (delta < 0) return "competitor";
  return "tie";
}

function joinAnd(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function hostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function categoryScore(report: AuditReport, id: ScoreCategoryId): number {
  return report.scores.categories.find((category) => category.id === id)?.score ?? 0;
}

function categoryMeasured(report: AuditReport, id: ScoreCategoryId): boolean {
  return report.scores.categories.find((category) => category.id === id)?.measured ?? false;
}

function breakdownPoints(report: AuditReport, id: ScoreCategoryId, label: string): { points: number; max: number } {
  const part = report.scores.categories
    .find((category) => category.id === id)
    ?.breakdown.find((item) => item.label === label);
  return { points: part?.points ?? 0, max: part?.max ?? 0 };
}

function scaled(points: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((points / max) * 100)));
}

function llmsScore(report: AuditReport): number {
  const part = breakdownPoints(report, "entity", "llms.txt");
  return scaled(part.points, part.max);
}

function schemaScore(report: AuditReport): number {
  const parts =
    report.scores.categories.find((category) => category.id === "entity")?.breakdown.filter((item) => item.label !== "llms.txt") ??
    [];
  const points = parts.reduce((total, item) => total + item.points, 0);
  const max = parts.reduce((total, item) => total + item.max, 0);
  return scaled(points, max);
}

function llmsMeasured(report: AuditReport): boolean {
  const files = [report.llms.llmsTxt, report.llms.llmsFullTxt];
  return files.some((file) => file.valid || file.httpStatus !== null);
}

function pillar(
  id: CategoryDelta["id"],
  label: string,
  yours: number,
  competitor: number,
  yourMeasured: boolean,
  competitorMeasured: boolean,
  yourBlockReason?: string,
  competitorBlockReason?: string,
): CategoryDelta {
  const delta = yours - competitor;
  const row: CategoryDelta = {
    id,
    label,
    yours,
    competitor,
    delta,
    leader: leaderOf(delta),
    measured: yourMeasured && competitorMeasured,
    yourMeasured,
    competitorMeasured,
  };
  if (!yourMeasured && yourBlockReason) row.yourBlockReason = yourBlockReason;
  if (!competitorMeasured && competitorBlockReason) row.competitorBlockReason = competitorBlockReason;
  return row;
}

/** Why a page HTML fetch could not be scored. Undefined when the HTML was readable. */
export function pageBlockReason(report: AuditReport): string | undefined {
  if (report.page.readable) return undefined;
  if (report.page.httpStatus !== null && report.page.httpStatus >= 400) return `HTTP ${report.page.httpStatus}`;
  return "Fetch failed";
}

function unmeasuredReason(id: CategoryDelta["id"], report: AuditReport): string {
  if (id === "extractability" || id === "entity" || id === "citability") {
    return pageBlockReason(report) ?? "Fetch failed";
  }
  return "Fetch failed";
}

export function blockedSideLabel(reason: string | undefined, style: "ui" | "markdown" = "ui"): string {
  if (reason?.startsWith("HTTP ")) {
    return style === "markdown" ? `Blocked (${reason})` : `Blocked (${reason.slice("HTTP ".length)})`;
  }
  return "Unreachable";
}

export function pillarDeltaLabel(row: CategoryDelta): string {
  if (row.yourMeasured && row.competitorMeasured) {
    return row.delta > 0 ? `+${row.delta}` : String(row.delta);
  }
  const reasons = [row.yourBlockReason, row.competitorBlockReason];
  if (reasons.some((reason) => reason?.startsWith("HTTP "))) return "Blocked";
  return "--";
}

function sideStatus(label: string, report: AuditReport): string {
  if (report.page.httpStatus !== null) return `${label} HTTP ${report.page.httpStatus}`;
  return `${label} unreachable`;
}

function singleSideCallout(who: "Competitor" | "Your", audit: AuditReport, stillShown: string): string {
  const status = audit.page.httpStatus;
  if (status === 401 || status === 403 || status === 429) {
    return `${who} HTML returned HTTP ${status} (firewall/bot protection blocked direct page fetch, so only robots.txt and /llms.txt could be scored for that site. ${stillShown})`;
  }
  if (status !== null && status >= 400) {
    return `${who} HTML returned HTTP ${status} (the direct page fetch did not return readable HTML, so only robots.txt and /llms.txt could be scored for that site. ${stillShown})`;
  }
  return `${who} HTML could not be fetched (Unreachable). Only robots.txt and /llms.txt could be scored for that site. ${stillShown}`;
}

/** Shown when either page HTML fetch failed. Null when both HTML bodies were readable. */
export function htmlFetchCallout(report: ComparisonReport): string | null {
  const yoursBlocked = !report.yourAudit.page.readable;
  const theirsBlocked = !report.competitorAudit.page.readable;
  if (!yoursBlocked && !theirsBlocked) return null;
  if (yoursBlocked && theirsBlocked) {
    return `Both HTML fetches failed (${sideStatus("your site", report.yourAudit)}; ${sideStatus("competitor", report.competitorAudit)}). Only robots.txt and /llms.txt could be scored.`;
  }
  if (theirsBlocked) return singleSideCallout("Competitor", report.competitorAudit, "Your site's scores are still shown.");
  return singleSideCallout("Your", report.yourAudit, "The competitor's scores are still shown.");
}

function findBot(report: AuditReport, token: string, label: string, category: CrawlerCategory): CrawlerCheck {
  const found = [...report.robots.searchBots, ...report.robots.trainingBots].find((bot) => bot.token === token);
  if (found) return found;
  return {
    token,
    label,
    category,
    status: "not_specified",
    matchedRule: "Not in report",
    source: "none",
  };
}

function openEnough(status: CrawlerStatus): boolean {
  return status === "allowed" || status === "not_specified";
}

function accessClause(status: CrawlerStatus, names: string): string {
  if (status === "allowed") return `allows ${names}`;
  if (status === "restricted") return `restricts ${names}`;
  if (status === "not_specified") return `leaves ${names} unspecified`;
  return `blocks ${names}`;
}

function describeAccess(tokens: readonly string[], statusOf: (token: string) => CrawlerStatus): string {
  const groups = new Map<CrawlerStatus, string[]>();
  for (const token of tokens) {
    const status = statusOf(token);
    const list = groups.get(status) ?? [];
    list.push(token);
    groups.set(status, list);
  }
  return joinAnd([...groups.entries()].map(([status, names]) => accessClause(status, joinAnd(names))));
}

function bothReadable(yours: AuditReport, competitor: AuditReport): boolean {
  return Boolean(yours.page.readable && competitor.page.readable && yours.html && competitor.html);
}

function llmsState(file: LlmsFileReport): string {
  if (file.valid) return `publishes /llms.txt (${file.lineCount} lines, ${file.linkCount} links)`;
  if (file.soft404) return `returns HTML for /llms.txt (HTTP ${file.httpStatus ?? "200"})`;
  if (file.httpStatus === 404 || file.httpStatus === 410) return `returns HTTP ${file.httpStatus} for /llms.txt`;
  return `has no usable /llms.txt (HTTP ${file.httpStatus ?? "no response"})`;
}

function schemaWeight(html: HtmlReport): number {
  return html.jsonLdTypes.reduce((total, type) => {
    if (html.pageType.id === "homepage") {
      return total + (isHomepageEntityType(type) || type === "WebSite" ? 3 : 1);
    }
    if (html.pageType.id === "article") {
      return total + (isArticleSchemaType(type) || type === "Person" || type === "Organization" || type === "FAQPage" ? 3 : 1);
    }
    return total + (isGeneralPageSchemaType(type) || type === "FAQPage" ? 3 : 1);
  }, 0);
}

function pageTypeLabelOf(report: AuditReport): string {
  return report.html?.pageType.label ?? report.pageType.label;
}

function schemaList(types: string[]): string {
  if (types.length === 0) return "no JSON-LD types";
  return joinAnd(types.slice(0, 6));
}

export function publishDateLabel(html: HtmlReport, style: "ui" | "markdown" = "ui"): string {
  const present = html.datePublished || Boolean(html.publishedTime) || html.hasTimeElement;
  if (present) return style === "ui" ? "Present" : "yes";
  if (html.pageType.id !== "article") return "Not required";
  return style === "ui" ? "Missing" : "no";
}

function buildGaps(yours: AuditReport, competitor: AuditReport): PriorityGap[] {
  const drafts: DraftGap[] = [];
  const yourBots = new Map(crawlerDiffsOf(yours, competitor).map((row) => [row.token, row]));

  const blockedByYou = SEARCH_TOKENS.filter((token) => {
    const row = yourBots.get(token);
    return row ? row.yours.status === "blocked" && openEnough(row.competitor.status) : false;
  });
  const blockedByThem = SEARCH_TOKENS.filter((token) => {
    const row = yourBots.get(token);
    return row ? row.competitor.status === "blocked" && openEnough(row.yours.status) : false;
  });

  if (blockedByYou.length > 0) {
    const access = describeAccess(blockedByYou, (token) => yourBots.get(token)?.competitor.status ?? "not_specified");
    drafts.push({
      impact: "high",
      leader: "competitor",
      weight: 100 + blockedByYou.length,
      title: "Competitor search bots can fetch the page",
      detail: `The competitor ${access}. Your robots.txt blocks ${joinAnd([...blockedByYou])}.`,
    });
  }
  if (blockedByThem.length > 0) {
    const access = describeAccess(blockedByThem, (token) => yourBots.get(token)?.yours.status ?? "not_specified");
    drafts.push({
      impact: "high",
      leader: "yours",
      weight: 100 + blockedByThem.length,
      title: "Your search bots can fetch the page",
      detail: `Your robots.txt ${access}. The competitor blocks ${joinAnd([...blockedByThem])}.`,
    });
  }

  const openness = (status: CrawlerStatus) =>
    status === "blocked" ? 3 : status === "restricted" ? 2 : status === "not_specified" ? 1 : 0;
  const alreadyBlocked = new Set<string>([...blockedByYou, ...blockedByThem]);
  const youClearer = SEARCH_TOKENS.filter((token) => {
    const row = yourBots.get(token);
    return row ? !alreadyBlocked.has(token) && openness(row.yours.status) < openness(row.competitor.status) : false;
  });
  const theyClearer = SEARCH_TOKENS.filter((token) => {
    const row = yourBots.get(token);
    return row ? !alreadyBlocked.has(token) && openness(row.competitor.status) < openness(row.yours.status) : false;
  });
  if (youClearer.length > 0) {
    drafts.push({
      impact: "high",
      leader: "yours",
      weight: 85 + youClearer.length,
      title: "Your robots.txt is more open to live search bots",
      detail: `Your robots.txt ${describeAccess(youClearer, (token) => yourBots.get(token)?.yours.status ?? "allowed")}. The competitor ${describeAccess(youClearer, (token) => yourBots.get(token)?.competitor.status ?? "restricted")}.`,
    });
  }
  if (theyClearer.length > 0) {
    drafts.push({
      impact: "high",
      leader: "competitor",
      weight: 85 + theyClearer.length,
      title: "Competitor robots.txt is more open to live search bots",
      detail: `The competitor ${describeAccess(theyClearer, (token) => yourBots.get(token)?.competitor.status ?? "allowed")}. Your robots.txt ${describeAccess(theyClearer, (token) => yourBots.get(token)?.yours.status ?? "restricted")}.`,
    });
  }

  const extended = yourBots.get("Google-Extended");
  if (extended && extended.differs && (extended.yours.status === "blocked" || extended.competitor.status === "blocked")) {
    const youBlock = extended.yours.status === "blocked";
    drafts.push({
      impact: "high",
      leader: youBlock ? "competitor" : "yours",
      weight: 90,
      title: youBlock ? "Competitor leaves Google-Extended open" : "You leave Google-Extended open",
      detail: youBlock
        ? `The competitor ${accessClause(extended.competitor.status, "Google-Extended")}. Your robots.txt blocks it.`
        : `Your robots.txt ${accessClause(extended.yours.status, "Google-Extended")}. The competitor blocks it.`,
    });
  }

  if (!yours.page.readable && competitor.page.readable) {
    drafts.push({
      impact: "high",
      leader: "competitor",
      weight: 80,
      title: "Your page HTML could not be read",
      detail: yours.page.note ?? yours.page.error ?? "The fetch did not return readable HTML, so content scores are incomplete.",
    });
  } else if (yours.page.readable && !competitor.page.readable) {
    drafts.push({
      impact: "high",
      leader: "yours",
      weight: 80,
      title: "The competitor HTML could not be read",
      detail:
        competitor.page.note ??
        competitor.page.error ??
        "The fetch did not return readable HTML, so the competitor content scores are incomplete.",
    });
  }

  const yourLlms = yours.llms.llmsTxt.valid;
  const theirLlms = competitor.llms.llmsTxt.valid;
  if (yourLlms !== theirLlms) {
    drafts.push({
      impact: "medium",
      leader: theirLlms ? "competitor" : "yours",
      weight: 70,
      title: theirLlms ? "Competitor publishes /llms.txt" : "You publish /llms.txt",
      detail: `Your page ${llmsState(yours.llms.llmsTxt)}. The competitor ${llmsState(competitor.llms.llmsTxt)}.`,
    });
  }

  if (bothReadable(yours, competitor) && yours.html && competitor.html) {
    pushContentGaps(drafts, yours.html, competitor.html, yours, competitor);
  }

  const impactRank: Record<GapImpact, number> = { high: 0, medium: 1, low: 2 };
  drafts.sort((a, b) => impactRank[a.impact] - impactRank[b.impact] || b.weight - a.weight);
  const picked = drafts.slice(0, 7);
  const sides = new Set(picked.map((gap) => gap.leader));
  if (sides.size < 2) {
    const missing = picked[0]?.leader === "yours" ? "competitor" : "yours";
    const extra = drafts.find((gap) => gap.leader === missing && !picked.includes(gap));
    if (extra) {
      if (picked.length >= 7) picked.pop();
      picked.push(extra);
    }
  }
  return picked.map(({ impact, leader, title, detail }) => ({ impact, leader, title, detail }));
}

function pushContentGaps(drafts: DraftGap[], yours: HtmlReport, competitor: HtmlReport, yourReport: AuditReport, theirReport: AuditReport) {
  const wordDelta = competitor.wordCount - yours.wordCount;
  const listDelta = competitor.listCount - yours.listCount;
  if (Math.abs(wordDelta) >= 150) {
    const theyLead = wordDelta > 0;
    drafts.push({
      impact: Math.abs(wordDelta) >= 400 ? "high" : "medium",
      leader: theyLead ? "competitor" : "yours",
      weight: Math.abs(wordDelta),
      title: theyLead ? "Competitor ships more server-rendered text" : "You ship more server-rendered text",
      detail: `Competitor has ${competitor.wordCount.toLocaleString("en-US")} server-rendered words and ${competitor.listCount} lists. Your page has ${yours.wordCount.toLocaleString("en-US")} words and ${yours.listCount} lists.`,
    });
  } else if (Math.abs(listDelta) >= 2) {
    const theyLead = listDelta > 0;
    drafts.push({
      impact: "medium",
      leader: theyLead ? "competitor" : "yours",
      weight: 40 + Math.abs(listDelta),
      title: theyLead ? "Competitor has more lists" : "You have more lists",
      detail: `Lists in the initial HTML: you ${yours.listCount}, competitor ${competitor.listCount}. Tables: you ${yours.tableCount}, competitor ${competitor.tableCount}.`,
    });
  }

  const yourTypes = new Set(yours.jsonLdTypes);
  const theirTypes = new Set(competitor.jsonLdTypes);
  const typesDiffer =
    yours.jsonLdTypes.length !== competitor.jsonLdTypes.length ||
    yours.jsonLdTypes.some((type) => !theirTypes.has(type)) ||
    competitor.jsonLdTypes.some((type) => !yourTypes.has(type));
  if (typesDiffer) {
    const yourWeight = schemaWeight(yours);
    const theirWeight = schemaWeight(competitor);
    const theyLead = theirWeight > yourWeight;
    const youLead = yourWeight > theirWeight;
    drafts.push({
      impact: yours.jsonLdTypes.length === 0 || competitor.jsonLdTypes.length === 0 ? "high" : "medium",
      leader: theyLead ? "competitor" : "yours",
      weight: 60 + Math.abs(theirWeight - yourWeight),
      title: theyLead ? "Competitor has richer JSON-LD" : youLead ? "You have richer JSON-LD" : "JSON-LD types differ",
      detail: `Your page is a ${yours.pageType.label.toLowerCase()} with ${schemaList(yours.jsonLdTypes)}. The competitor is a ${competitor.pageType.label.toLowerCase()} with ${schemaList(competitor.jsonLdTypes)}.`,
    });
  }

  if (yours.author !== competitor.author) {
    drafts.push({
      impact: "medium",
      leader: competitor.author ? "competitor" : "yours",
      weight: 35,
      title: competitor.author ? "Competitor names an author" : "You name an author",
      detail: `JSON-LD author: you ${yours.author ? "yes" : "no"}, competitor ${competitor.author ? "yes" : "no"}.`,
    });
  }

  const youDated = yours.datePublished || Boolean(yours.publishedTime) || yours.hasTimeElement;
  const theyDated = competitor.datePublished || Boolean(competitor.publishedTime) || competitor.hasTimeElement;
  if (yours.pageType.id === "article" && competitor.pageType.id === "article" && youDated !== theyDated) {
    drafts.push({
      impact: "low",
      leader: theyDated ? "competitor" : "yours",
      weight: 20,
      title: theyDated ? "Competitor exposes a publish date" : "You expose a publish date",
      detail: `Publish date signal: you ${youDated ? "yes" : "no"}, competitor ${theyDated ? "yes" : "no"}.`,
    });
  }

  if (yourReport.page.canonicalMatches !== theirReport.page.canonicalMatches) {
    const youMatch = yourReport.page.canonicalMatches === true;
    const theyMatch = theirReport.page.canonicalMatches === true;
    if (youMatch !== theyMatch) {
      drafts.push({
        impact: "medium",
        leader: theyMatch ? "competitor" : "yours",
        weight: 45,
        title: theyMatch ? "Competitor canonical matches the final URL" : "Your canonical matches the final URL",
        detail: `Canonical match: you ${yourReport.page.canonicalMatches === true ? "yes" : yourReport.page.canonicalMatches === false ? "no" : "missing"}, competitor ${theirReport.page.canonicalMatches === true ? "yes" : theirReport.page.canonicalMatches === false ? "no" : "missing"}.`,
      });
    }
  }

  const numberDelta = competitor.numberCount - yours.numberCount;
  if (Math.abs(numberDelta) >= 4) {
    drafts.push({
      impact: "low",
      leader: numberDelta > 0 ? "competitor" : "yours",
      weight: Math.abs(numberDelta),
      title: numberDelta > 0 ? "Competitor HTML includes more numbers" : "Your HTML includes more numbers",
      detail: `Numeric tokens in the initial HTML: you ${yours.numberCount}, competitor ${competitor.numberCount}.`,
    });
  }

  const linkDelta = competitor.externalDomainCount - yours.externalDomainCount;
  if (Math.abs(linkDelta) >= 2) {
    drafts.push({
      impact: "low",
      leader: linkDelta > 0 ? "competitor" : "yours",
      weight: 15 + Math.abs(linkDelta),
      title: linkDelta > 0 ? "Competitor cites more outside domains" : "You cite more outside domains",
      detail: `Outbound domains: you ${yours.externalDomainCount}, competitor ${competitor.externalDomainCount}.`,
    });
  }

  if (yours.h1Count === 0 && competitor.h1Count > 0) {
    drafts.push({
      impact: "medium",
      leader: "competitor",
      weight: 30,
      title: "Competitor has an H1",
      detail: `H1 count: you 0, competitor ${competitor.h1Count}.`,
    });
  } else if (competitor.h1Count === 0 && yours.h1Count > 0) {
    drafts.push({
      impact: "medium",
      leader: "yours",
      weight: 30,
      title: "You have an H1",
      detail: `H1 count: you ${yours.h1Count}, competitor 0.`,
    });
  }
}

function crawlerDiffsOf(yours: AuditReport, competitor: AuditReport): CrawlerDiff[] {
  return CRAWLERS.map((def) => {
    const yourBot = findBot(yours, def.token, def.label, def.category);
    const theirBot = findBot(competitor, def.token, def.label, def.category);
    return {
      token: def.token,
      label: def.label,
      category: def.category,
      yours: yourBot,
      competitor: theirBot,
      differs: yourBot.status !== theirBot.status,
    };
  });
}

function verdictFor(delta: number, winner: CompareWinner, incomplete: boolean): string {
  const points = Math.abs(delta);
  const noun = points === 1 ? "point" : "points";
  const base =
    winner === "tie"
      ? "The overall scores are tied."
      : winner === "yours"
        ? `Your page leads by ${points} ${noun}.`
        : `The competitor leads by ${points} ${noun}.`;
  if (!incomplete) return base;
  return `${base} One or both checks are incomplete, so treat the gap as a fetch result, not a full content grade.`;
}

export function buildComparison(yourAudit: AuditReport, competitorAudit: AuditReport): ComparisonReport {
  const scoreDelta = yourAudit.scores.overall - competitorAudit.scores.overall;
  const winner = leaderOf(scoreDelta);
  const yourExtractable = categoryMeasured(yourAudit, "extractability");
  const theirExtractable = categoryMeasured(competitorAudit, "extractability");
  const yourCitable = categoryMeasured(yourAudit, "citability");
  const theirCitable = categoryMeasured(competitorAudit, "citability");
  const yourSchema = yourAudit.page.readable;
  const theirSchema = competitorAudit.page.readable;
  const yourCrawl = categoryMeasured(yourAudit, "crawl");
  const theirCrawl = categoryMeasured(competitorAudit, "crawl");
  const yourLlms = llmsMeasured(yourAudit);
  const theirLlms = llmsMeasured(competitorAudit);

  const categoryDeltas: CategoryDelta[] = [
    pillar(
      "crawl",
      "AI Search Crawler Access",
      categoryScore(yourAudit, "crawl"),
      categoryScore(competitorAudit, "crawl"),
      yourCrawl,
      theirCrawl,
      yourCrawl ? undefined : unmeasuredReason("crawl", yourAudit),
      theirCrawl ? undefined : unmeasuredReason("crawl", competitorAudit),
    ),
    pillar(
      "llms",
      "/llms.txt & Discovery",
      llmsScore(yourAudit),
      llmsScore(competitorAudit),
      yourLlms,
      theirLlms,
      yourLlms ? undefined : unmeasuredReason("llms", yourAudit),
      theirLlms ? undefined : unmeasuredReason("llms", competitorAudit),
    ),
    pillar(
      "extractability",
      "SSR Extractability & Content Depth",
      categoryScore(yourAudit, "extractability"),
      categoryScore(competitorAudit, "extractability"),
      yourExtractable,
      theirExtractable,
      yourExtractable ? undefined : unmeasuredReason("extractability", yourAudit),
      theirExtractable ? undefined : unmeasuredReason("extractability", competitorAudit),
    ),
    pillar(
      "entity",
      "Structured Data & Entity Signals",
      schemaScore(yourAudit),
      schemaScore(competitorAudit),
      yourSchema,
      theirSchema,
      yourSchema ? undefined : unmeasuredReason("entity", yourAudit),
      theirSchema ? undefined : unmeasuredReason("entity", competitorAudit),
    ),
    pillar(
      "citability",
      "Citability & Attribution Signals",
      categoryScore(yourAudit, "citability"),
      categoryScore(competitorAudit, "citability"),
      yourCitable,
      theirCitable,
      yourCitable ? undefined : unmeasuredReason("citability", yourAudit),
      theirCitable ? undefined : unmeasuredReason("citability", competitorAudit),
    ),
  ];

  const crawlerDiffs = crawlerDiffsOf(yourAudit, competitorAudit);
  const incomplete = yourAudit.scores.partial || competitorAudit.scores.partial;

  return {
    ok: true,
    yourAudit,
    competitorAudit,
    scoreDelta,
    winner,
    verdict: verdictFor(scoreDelta, winner, incomplete),
    categoryDeltas,
    crawlerDiffs,
    priorityGaps: buildGaps(yourAudit, competitorAudit),
  };
}

function statusWord(status: CrawlerStatus): string {
  if (status === "allowed") return "allowed";
  if (status === "blocked") return "blocked";
  if (status === "restricted") return "restricted";
  return "not specified";
}

function metric(label: string, yours: string, competitor: string): string {
  return `- ${label}: you ${yours}; competitor ${competitor}`;
}

function htmlValue(report: AuditReport, read: (html: HtmlReport) => string): string {
  if (!report.html || !report.page.readable) return blockedSideLabel(pageBlockReason(report), "markdown");
  return read(report.html);
}

export function comparisonToMarkdown(
  report: ComparisonReport,
  meta: { columnTitle: string; columnHref: string; toolUrl: string },
): string {
  const yours = report.yourAudit;
  const competitor = report.competitorAudit;
  const lines: string[] = [
    "# Competitor AI Citability Brief",
    "",
    `Your URL: ${yours.normalizedUrl}`,
    `Competitor URL: ${competitor.normalizedUrl}`,
    `Compared: ${new Date().toISOString()}`,
    "",
    "## Verdict",
    "",
    report.verdict,
    `Your score: ${yours.scores.overall}/100${yours.scores.partial ? " (incomplete)" : ""}`,
    `Competitor score: ${competitor.scores.overall}/100${competitor.scores.partial ? " (incomplete)" : ""}`,
    `Delta (yours minus competitor): ${report.scoreDelta > 0 ? `+${report.scoreDelta}` : report.scoreDelta}`,
    `Winner: ${report.winner === "yours" ? hostLabel(yours.normalizedUrl) : report.winner === "competitor" ? hostLabel(competitor.normalizedUrl) : "tie"}`,
    "",
    `Prepared for review with the Competitor AI Citability Diff.`,
    `Author: ${AUDIT_AUTHOR}`,
    `Tool: ${meta.toolUrl}`,
    "",
    "## Priority gaps",
    "",
  ];

  if (report.priorityGaps.length === 0) {
    lines.push("No material gap stood out from the fetched HTML, robots.txt, and llms.txt.");
  } else {
    report.priorityGaps.forEach((gap, index) => {
      const who = gap.leader === "yours" ? "You lead" : "Competitor leads";
      lines.push(`${index + 1}. **${gap.impact[0]?.toUpperCase()}${gap.impact.slice(1)}.** ${who}. ${gap.title}. ${gap.detail}`);
    });
  }

  lines.push("", "## Pillars", "");
  const fetchNote = htmlFetchCallout(report);
  if (fetchNote) lines.push(fetchNote, "");
  for (const pillarRow of report.categoryDeltas) {
    const yoursValue = pillarRow.yourMeasured
      ? String(pillarRow.yours)
      : blockedSideLabel(pillarRow.yourBlockReason, "markdown");
    const theirValue = pillarRow.competitorMeasured
      ? String(pillarRow.competitor)
      : blockedSideLabel(pillarRow.competitorBlockReason, "markdown");
    lines.push(`- ${pillarRow.label}: you ${yoursValue}, competitor ${theirValue}, delta ${pillarDeltaLabel(pillarRow)}`);
  }

  lines.push("", "## AI crawler access", "");
  const diffs = report.crawlerDiffs.filter((row) => row.differs);
  const rows = diffs.length > 0 ? diffs : report.crawlerDiffs;
  if (diffs.length === 0) lines.push("All 13 bots have the same access on both URLs.", "");
  for (const row of rows) {
    lines.push(
      `- ${row.token} (${row.category}): you ${statusWord(row.yours.status)} (${row.yours.matchedRule}); competitor ${statusWord(row.competitor.status)} (${row.competitor.matchedRule})`,
    );
  }

  lines.push(
    "",
    "## Extractability, schema, and citability",
    "",
    metric("Visible words", htmlValue(yours, (html) => String(html.wordCount)), htmlValue(competitor, (html) => String(html.wordCount))),
    metric(
      "Headings",
      htmlValue(yours, (html) => `${html.h1Count} H1, ${html.h2Count} H2, ${html.h3Count} H3`),
      htmlValue(competitor, (html) => `${html.h1Count} H1, ${html.h2Count} H2, ${html.h3Count} H3`),
    ),
    metric("Lists", htmlValue(yours, (html) => String(html.listCount)), htmlValue(competitor, (html) => String(html.listCount))),
    metric("Tables", htmlValue(yours, (html) => String(html.tableCount)), htmlValue(competitor, (html) => String(html.tableCount))),
    metric("Numbers", htmlValue(yours, (html) => String(html.numberCount)), htmlValue(competitor, (html) => String(html.numberCount))),
    metric(
      "Outbound domains",
      htmlValue(yours, (html) => String(html.externalDomainCount)),
      htmlValue(competitor, (html) => String(html.externalDomainCount)),
    ),
    metric("Detected page type", pageTypeLabelOf(yours), pageTypeLabelOf(competitor)),
    metric(
      "JSON-LD types",
      htmlValue(yours, (html) => (html.jsonLdTypes.length ? html.jsonLdTypes.join(", ") : "none")),
      htmlValue(competitor, (html) => (html.jsonLdTypes.length ? html.jsonLdTypes.join(", ") : "none")),
    ),
    metric("llms.txt", llmsState(yours.llms.llmsTxt), llmsState(competitor.llms.llmsTxt)),
    metric(
      "llms-full.txt",
      yours.llms.llmsFullTxt.valid ? "present" : `absent (HTTP ${yours.llms.llmsFullTxt.httpStatus ?? "n/a"})`,
      competitor.llms.llmsFullTxt.valid ? "present" : `absent (HTTP ${competitor.llms.llmsFullTxt.httpStatus ?? "n/a"})`,
    ),
    metric(
      "HTTP status",
      yours.page.httpStatus === null ? "not fetched" : String(yours.page.httpStatus),
      competitor.page.httpStatus === null ? "not fetched" : String(competitor.page.httpStatus),
    ),
    metric(
      "Canonical",
      yours.page.readable ? (yours.page.canonical ?? "none") : blockedSideLabel(pageBlockReason(yours), "markdown"),
      competitor.page.readable ? (competitor.page.canonical ?? "none") : blockedSideLabel(pageBlockReason(competitor), "markdown"),
    ),
    metric(
      "Author",
      htmlValue(yours, (html) => (html.author ? "yes" : "no")),
      htmlValue(competitor, (html) => (html.author ? "yes" : "no")),
    ),
    metric(
      "Publish date",
      htmlValue(yours, (html) => publishDateLabel(html, "markdown")),
      htmlValue(competitor, (html) => publishDateLabel(html, "markdown")),
    ),
    "",
    "A crawler can fetch a URL and still have nothing clean to cite. Access and extractability are different checks.",
    `${meta.columnTitle}: ${meta.columnHref}`,
    "",
    AUDIT_AUTHOR,
  );

  return lines.join("\n");
}

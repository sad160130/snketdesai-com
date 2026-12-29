import {
  isArticleSchemaType,
  isGeneralPageSchemaType,
  isHomepageEntityType,
  schemaChecksFor,
} from "@/lib/ai-audit/page-type";
import type {
  CrawlerCheck,
  HtmlReport,
  LlmsFileReport,
  PageReport,
  Recommendation,
  RecommendationPriority,
  RobotsReport,
  ScoreBreakdown,
  ScoreCategory,
} from "@/lib/ai-audit/types";

type Draft = Recommendation & { rank: number };

const ARTICLE_SUPPORT_TYPES = new Set([
  "FAQPage",
  "Product",
  "WebPage",
  "ItemPage",
  "Organization",
  "Person",
  "BreadcrumbList",
]);

function clamp(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function robotsMeasured(robots: RobotsReport): boolean {
  if (robots.found) return true;
  if (robots.httpStatus === 404 || robots.httpStatus === 410) return true;
  if (robots.httpStatus === 200) return true;
  return false;
}

function botPoints(bot: CrawlerCheck, measured: boolean): number {
  if (!measured) return 5;
  if (bot.status === "allowed") return 10;
  if (bot.status === "not_specified") return 8;
  if (bot.status === "restricted") return 5;
  return 0;
}

function httpPoints(page: PageReport): ScoreBreakdown {
  if (page.httpStatus === null) {
    return {
      label: "HTTP status",
      points: 0,
      max: 25,
      detail: page.error ?? "The page fetch did not complete.",
    };
  }
  if (page.httpStatus >= 200 && page.httpStatus < 300) {
    const timing = page.responseTimeMs === null ? "" : ` in ${page.responseTimeMs} ms`;
    return {
      label: "HTTP status",
      points: 25,
      max: 25,
      detail: `HTTP ${page.httpStatus}${timing}.`,
    };
  }
  if (page.httpStatus === 401 || page.httpStatus === 403 || page.httpStatus === 429) {
    return {
      label: "HTTP status",
      points: 8,
      max: 25,
      detail: `HTTP ${page.httpStatus}. The audit could not read the page HTML.`,
    };
  }
  if (page.httpStatus === 404 || page.httpStatus === 410) {
    return { label: "HTTP status", points: 0, max: 25, detail: `HTTP ${page.httpStatus}.` };
  }
  if (page.httpStatus >= 500) {
    return { label: "HTTP status", points: 5, max: 25, detail: `HTTP ${page.httpStatus}.` };
  }
  return { label: "HTTP status", points: 8, max: 25, detail: `HTTP ${page.httpStatus}.` };
}

function directivePoints(page: PageReport): ScoreBreakdown {
  if (page.httpStatus === null) {
    return {
      label: "Index and snippet directives",
      points: 8,
      max: 15,
      detail: "Directives could not be confirmed because the page fetch did not complete.",
    };
  }
  const hits: string[] = [];
  let points = 15;
  if (page.directives.noindex) {
    points -= 15;
    hits.push("noindex");
  }
  if (page.directives.nosnippet) {
    points -= 8;
    hits.push(page.directives.maxSnippet === "0" ? "max-snippet:0" : "nosnippet");
  }
  if (page.directives.noai) {
    points -= 8;
    hits.push("noai");
  }
  if (page.directives.noimageai) {
    points -= 2;
    hits.push("noimageai");
  }
  points = Math.max(0, points);
  if (!page.readable && hits.length === 0) {
    return {
      label: "Index and snippet directives",
      points: 12,
      max: 15,
      detail: "No X-Robots-Tag directive on the response. Meta robots was not read because the HTML was not usable.",
    };
  }
  if (hits.length === 0) {
    return {
      label: "Index and snippet directives",
      points,
      max: 15,
      detail: "No noindex, nosnippet, or noai directive.",
    };
  }
  return {
    label: "Index and snippet directives",
    points,
    max: 15,
    detail: `Found ${hits.join(", ")}.`,
  };
}

function wordPoints(html: HtmlReport): ScoreBreakdown {
  let points = 0;
  if (html.wordCount >= 500) points = 40;
  else if (html.wordCount >= 300) points = 34;
  else if (html.wordCount >= 150) points = 26;
  else if (html.wordCount >= 100) points = 18;
  else if (html.wordCount >= 40) points = 8;
  if (html.likelyJsShell || html.likelyChallenge) points = Math.min(points, 8);
  const flag = html.likelyJsShell
    ? " The markup looks like a JavaScript shell."
    : html.likelyChallenge
      ? " The markup looks like a bot challenge, not the article."
      : "";
  return {
    label: "Visible words",
    points,
    max: 40,
    detail: `${html.wordCount} visible words in the initial HTML.${flag}`,
  };
}

function headingPoints(html: HtmlReport): ScoreBreakdown {
  let points = 0;
  if (html.h1Count === 1) points += 15;
  else if (html.h1Count > 1) points += 8;
  const subheads = html.h2Count + html.h3Count;
  if (subheads >= 2) points += 10;
  else if (subheads === 1) points += 6;
  return {
    label: "Headings",
    points,
    max: 25,
    detail: `${html.h1Count} H1, ${html.h2Count} H2, ${html.h3Count} H3.`,
  };
}

function canonicalPoints(page: PageReport): ScoreBreakdown {
  if (page.canonicalMatches === true) {
    return { label: "Canonical", points: 20, max: 20, detail: "Canonical matches the final URL." };
  }
  if (page.canonicalMatches === false) {
    return {
      label: "Canonical",
      points: 0,
      max: 20,
      detail: `Canonical is ${page.canonical}, final URL is ${page.finalUrl}.`,
    };
  }
  return { label: "Canonical", points: 8, max: 20, detail: "No canonical link in the HTML." };
}

function semanticPoints(html: HtmlReport): ScoreBreakdown {
  if (html.mainPresent && html.articlePresent) {
    return { label: "Semantic structure", points: 15, max: 15, detail: "Both main and article are present." };
  }
  if (html.mainPresent || html.articlePresent) {
    const which = html.mainPresent ? "main" : "article";
    return { label: "Semantic structure", points: 10, max: 15, detail: `Found ${which}.` };
  }
  return { label: "Semantic structure", points: 0, max: 15, detail: "No main or article element." };
}

function typePoints(html: HtmlReport): ScoreBreakdown {
  const types = html.jsonLdTypes;
  const pageType = html.pageType;
  const prefix = `Detected page type: ${pageType.label}.`;

  if (pageType.id === "homepage") {
    if (types.some((type) => isHomepageEntityType(type))) {
      return {
        label: "JSON-LD type",
        points: 30,
        max: 30,
        detail: `${prefix} Homepage entity types: ${types.join(", ")}.`,
      };
    }
    if (types.includes("WebSite") && html.publisher) {
      return {
        label: "JSON-LD type",
        points: 30,
        max: 30,
        detail: `${prefix} WebSite includes a publisher. Types: ${types.join(", ")}.`,
      };
    }
    if (types.includes("WebSite")) {
      return {
        label: "JSON-LD type",
        points: 22,
        max: 30,
        detail: `${prefix} WebSite is present. Add Organization, Person, or LocalBusiness, or nest a publisher. Types: ${types.join(", ")}.`,
      };
    }
    if (types.length > 0) {
      return {
        label: "JSON-LD type",
        points: 14,
        max: 30,
        detail: `${prefix} Types: ${types.join(", ")}. A homepage is clearer with Organization, Person, LocalBusiness, or WebSite.`,
      };
    }
    return {
      label: "JSON-LD type",
      points: 0,
      max: 30,
      detail: `${prefix} No JSON-LD types found. A homepage should name the Organization, Person, or LocalBusiness.`,
    };
  }

  if (pageType.id === "article" || pageType.id === "reference") {
    if (types.some((type) => isArticleSchemaType(type))) {
      return {
        label: "JSON-LD type",
        points: 30,
        max: 30,
        detail: `${prefix} Article-like types: ${types.join(", ")}.`,
      };
    }
    if (types.some((type) => ARTICLE_SUPPORT_TYPES.has(type))) {
      return {
        label: "JSON-LD type",
        points: 22,
        max: 30,
        detail: `${prefix} Types: ${types.join(", ")}. Add Article, BlogPosting, or NewsArticle.`,
      };
    }
    if (types.length > 0) {
      return {
        label: "JSON-LD type",
        points: 14,
        max: 30,
        detail: `${prefix} Types: ${types.join(", ")}. Add Article, BlogPosting, or NewsArticle.`,
      };
    }
    return {
      label: "JSON-LD type",
      points: 0,
      max: 30,
      detail: `${prefix} No JSON-LD types found. An article should use Article, BlogPosting, or NewsArticle.`,
    };
  }

  if (pageType.id === "product" && types.some((type) => type === "Product" || type === "ProductGroup" || type === "Offer")) {
    return {
      label: "JSON-LD type",
      points: 30,
      max: 30,
      detail: `${prefix} Product types: ${types.join(", ")}.`,
    };
  }

  if (pageType.id === "local_business" && types.some((type) => isHomepageEntityType(type) || type === "LocalBusiness")) {
    return {
      label: "JSON-LD type",
      points: 30,
      max: 30,
      detail: `${prefix} Local business types: ${types.join(", ")}.`,
    };
  }

  if (pageType.id === "scripture" && types.some((type) => type === "Book" || type === "CreativeWork" || type === "WebPage" || isArticleSchemaType(type))) {
    return {
      label: "JSON-LD type",
      points: 30,
      max: 30,
      detail: `${prefix} Source-text types: ${types.join(", ")}.`,
    };
  }

  if (types.some((type) => isGeneralPageSchemaType(type))) {
    return {
      label: "JSON-LD type",
      points: 30,
      max: 30,
      detail: `${prefix} Page types: ${types.join(", ")}.`,
    };
  }
  if (types.some((type) => type === "BreadcrumbList" || isArticleSchemaType(type))) {
    return {
      label: "JSON-LD type",
      points: 22,
      max: 30,
      detail: `${prefix} Types: ${types.join(", ")}. A WebPage, Product, SoftwareApplication, or FAQPage type would match this page more closely.`,
    };
  }
  if (types.length > 0) {
    return {
      label: "JSON-LD type",
      points: 14,
      max: 30,
      detail: `${prefix} Types: ${types.join(", ")}.`,
    };
  }
  return {
    label: "JSON-LD type",
    points: 0,
    max: 30,
    detail: `${prefix} No JSON-LD types found. Add WebPage, Product, SoftwareApplication, or another type that matches the page.`,
  };
}

function namedPublisher(html: HtmlReport): boolean {
  if (html.publisher) return true;
  if (html.pageType.id === "article") return false;
  return html.jsonLdTypes.some((type) => isHomepageEntityType(type) || type === "Product" || type === "SoftwareApplication");
}

function attributionPoints(html: HtmlReport): ScoreBreakdown {
  let points = 0;
  const parts: string[] = [];
  if (html.pageType.id === "article" || html.pageType.id === "reference") {
    if (html.author) {
      points += 12;
      parts.push("author");
    }
    if (html.publisher) {
      points += 8;
      parts.push("publisher");
    }
    if (html.sameAs) {
      points += 5;
      parts.push("sameAs");
    }
    return {
      label: "Attribution",
      points,
      max: 25,
      detail: parts.length ? `Found ${parts.join(", ")}.` : "No author, publisher, or sameAs in JSON-LD.",
    };
  }

  if (namedPublisher(html)) {
    points += 12;
    parts.push(html.publisher ? "publisher" : "organization");
  }
  if (html.sameAs) {
    points += 8;
    parts.push("sameAs");
  }
  if (html.author) {
    points += 5;
    parts.push("author");
  }
  return {
    label: "Attribution",
    points,
    max: 25,
    detail: parts.length
      ? `Found ${parts.join(", ")}. Detected page type: ${html.pageType.label}.`
      : `No publisher, organization, or sameAs in JSON-LD. Detected page type: ${html.pageType.label}.`,
  };
}

function datePoints(html: HtmlReport): ScoreBreakdown {
  const published = html.datePublished || Boolean(html.publishedTime) || html.hasTimeElement;
  const modified = html.dateModified || Boolean(html.modifiedTime);
  if (html.pageType.id !== "article") {
    const found = published || modified
      ? ` A date signal is present, and it is optional for this page type.`
      : "";
    return {
      label: "Dates",
      points: 20,
      max: 20,
      detail: `Publish date is not required on ${html.pageType.label}.${found}`,
    };
  }
  let points = 0;
  if (published) points += 12;
  if (modified) points += 8;
  const detail = published || modified
    ? `Publish signal: ${published ? "yes" : "no"}. Update signal: ${modified ? "yes" : "no"}.`
    : "No JSON-LD date, article time meta, or time element.";
  return { label: "Dates", points, max: 20, detail };
}

function llmsPoints(llmsTxt: LlmsFileReport, llmsFullTxt: LlmsFileReport): ScoreBreakdown {
  let points = 0;
  if (llmsTxt.valid) points += 18;
  if (llmsFullTxt.valid) points += 7;
  const llmsState = llmsTxt.valid
    ? `llms.txt is markdown (${llmsTxt.lineCount} lines, ${llmsTxt.linkCount} links)`
    : llmsTxt.soft404
      ? "llms.txt returned HTML"
      : `llms.txt ${llmsTxt.httpStatus ?? "was not fetched"}`;
  const fullState = llmsFullTxt.valid ? "llms-full.txt is present" : "llms-full.txt is absent";
  return { label: "llms.txt", points, max: 25, detail: `${llmsState}. ${fullState}.` };
}

function listPoints(html: HtmlReport): ScoreBreakdown {
  const points = html.listCount >= 2 ? 20 : html.listCount === 1 ? 12 : 0;
  return { label: "Lists", points, max: 20, detail: `${html.listCount} lists in the main content.` };
}

function tablePoints(html: HtmlReport): ScoreBreakdown {
  return {
    label: "Tables",
    points: html.tableCount > 0 ? 15 : 0,
    max: 15,
    detail: `${html.tableCount} tables in the main content.`,
  };
}

function citationPoints(html: HtmlReport): ScoreBreakdown {
  const count = html.externalDomainCount;
  const points = count >= 5 ? 25 : count >= 3 ? 18 : count >= 1 ? 12 : 0;
  return {
    label: "Outbound citations",
    points,
    max: 25,
    detail:
      count === 0
        ? "No links to other domains in the main content."
        : `${count} other domains in the main content, including ${html.externalDomains.slice(0, 3).join(", ")}.`,
  };
}

function descriptionPoints(page: PageReport): ScoreBreakdown {
  const description = page.description?.trim() ?? "";
  if (!description) {
    return { label: "Meta description", points: 0, max: 20, detail: "No meta description." };
  }
  const points = description.length >= 70 && description.length <= 170 ? 20 : 10;
  return {
    label: "Meta description",
    points,
    max: 20,
    detail: `${description.length} characters.`,
  };
}

function paragraphPoints(html: HtmlReport): ScoreBreakdown {
  const concise = html.conciseParagraphCount;
  const points = concise >= 4 ? 20 : concise >= 2 ? 14 : concise === 1 ? 8 : html.paragraphCount >= 3 ? 4 : 0;
  return {
    label: "Concise paragraphs",
    points,
    max: 20,
    detail: `${html.paragraphCount} paragraphs in the main content, ${concise} in the 20 to 80 word range.`,
  };
}

function sum(parts: ScoreBreakdown[]): number {
  return clamp(parts.reduce((total, part) => total + part.points, 0));
}

function unavailable(label: string, max: number, detail: string): ScoreBreakdown {
  return { label, points: 0, max, detail };
}

function sourcePhrase(bot: CrawlerCheck): string {
  if (bot.source === "explicit") return "explicit group";
  if (bot.source === "wildcard") return "wildcard *";
  return "no group";
}

function listTokens(bots: CrawlerCheck[]): string {
  return bots.map((bot) => bot.token).join(", ");
}

export function scoreAudit(input: {
  normalizedUrl: string;
  robots: RobotsReport;
  llmsTxt: LlmsFileReport;
  llmsFullTxt: LlmsFileReport;
  page: PageReport;
  html: HtmlReport | null;
}): { categories: ScoreCategory[]; overall: number; partial: boolean; partialReason: string | null; recommendations: Recommendation[] } {
  const measuredRobots = robotsMeasured(input.robots);
  const search = input.robots.searchBots;
  const botScore = search.reduce((total, bot) => total + botPoints(bot, measuredRobots), 0);
  const blocked = search.filter((bot) => bot.status === "blocked");
  const restricted = search.filter((bot) => bot.status === "restricted");
  const openCount = search.filter(
    (bot) =>
      bot.status === "allowed" ||
      bot.status === "restricted" ||
      (measuredRobots && bot.status === "not_specified"),
  ).length;

  const otherPathNote = search
    .map((bot) => bot.matchedRule)
    .find((rule) => /also Disallow:/i.test(rule));
  const otherPaths = otherPathNote
    ?.match(/also Disallow: ([^)]+)/i)?.[1]
    ?.replace(/Disallow:\s*/gi, "")
    .trim();
  const botDetail = !measuredRobots
    ? "robots.txt could not be checked, so each live search bot is scored as unknown."
    : blocked.length === 0
      ? `${openCount} of ${search.length} live search bots can fetch ${input.robots.testedPath}.${
          otherPaths ? ` Other paths are disallowed (${otherPaths}). That does not change access to this URL.` : ""
        }`
      : `${listTokens(blocked)} blocked on ${input.robots.testedPath}. ${openCount} of ${search.length} are open or unspecified.`;

  const http = httpPoints(input.page);
  const directives = directivePoints(input.page);
  const crawlParts: ScoreBreakdown[] = [
    { label: "Live search bots", points: botScore, max: 60, detail: botDetail },
    http,
    directives,
  ];

  const html = input.html;
  const readable = input.page.readable && html !== null;
  const extractParts = readable && html
    ? [wordPoints(html), headingPoints(html), canonicalPoints(input.page), semanticPoints(html)]
    : [
        unavailable("Visible words", 40, "Page HTML was not readable."),
        unavailable("Headings", 25, "Page HTML was not readable."),
        unavailable("Canonical", 20, "Page HTML was not readable."),
        unavailable("Semantic structure", 15, "Page HTML was not readable."),
      ];

  const entityParts = readable && html
    ? [
        {
          label: "Detected page type",
          points: 0,
          max: 0,
          detail: `${html.pageType.label}. ${html.pageType.reason} ${schemaChecksFor(html.pageType)}`,
        },
        typePoints(html),
        attributionPoints(html),
        datePoints(html),
        llmsPoints(input.llmsTxt, input.llmsFullTxt),
      ]
    : [
        unavailable("JSON-LD type", 30, "Page HTML was not readable."),
        unavailable("Attribution", 25, "Page HTML was not readable."),
        unavailable("Dates", 20, "Page HTML was not readable."),
        llmsPoints(input.llmsTxt, input.llmsFullTxt),
      ];

  const citabilityParts = readable && html
    ? [listPoints(html), tablePoints(html), citationPoints(html), descriptionPoints(input.page), paragraphPoints(html)]
    : [
        unavailable("Lists", 20, "Page HTML was not readable."),
        unavailable("Tables", 15, "Page HTML was not readable."),
        unavailable("Outbound citations", 25, "Page HTML was not readable."),
        unavailable("Meta description", 20, "Page HTML was not readable."),
        unavailable("Concise paragraphs", 20, "Page HTML was not readable."),
      ];

  const crawlSummary = !measuredRobots
    ? `Crawler rules were not available. ${http.detail}`
    : blocked.length
      ? `${blocked.length} of ${search.length} live search bots are blocked. ${http.detail}`
      : `Live search bots can fetch this path. ${http.detail}`;

  const extractSummary = readable && html
    ? `${html.wordCount} visible words, ${html.h1Count} H1, canonical ${input.page.canonicalMatches === true ? "aligned" : input.page.canonicalMatches === false ? "mismatched" : "missing"}.`
    : "Not measured. The page HTML was not available, so this is not a content grade.";

  const entitySummary = readable && html
    ? html.jsonLdTypes.length
      ? `Detected page type: ${html.pageType.label}. JSON-LD: ${html.jsonLdTypes.slice(0, 6).join(", ")}. ${input.llmsTxt.valid ? "llms.txt is present." : "llms.txt is missing."}`
      : `Detected page type: ${html.pageType.label}. No JSON-LD types. ${input.llmsTxt.valid ? "llms.txt is present." : "llms.txt is missing."}`
    : `Schema was not read from the page. ${llmsPoints(input.llmsTxt, input.llmsFullTxt).detail}`;

  const citabilitySummary = readable && html
    ? `${html.listCount} lists, ${html.tableCount} tables, ${html.externalDomainCount} cited domains in the main content, ${html.conciseParagraphCount} concise paragraphs.`
    : "Not measured. The page HTML was not available, so this is not a content grade.";

  const categories: ScoreCategory[] = [
    {
      id: "crawl",
      label: "AI Search Crawl Access",
      score: sum(crawlParts),
      weight: 0.3,
      measured: true,
      summary: crawlSummary,
      breakdown: crawlParts,
    },
    {
      id: "extractability",
      label: "Server-Side Extractability",
      score: sum(extractParts),
      weight: 0.3,
      measured: readable,
      summary: extractSummary,
      breakdown: extractParts,
    },
    {
      id: "entity",
      label: "Entity & Schema Clarity",
      score: sum(entityParts),
      weight: 0.2,
      measured: readable || input.llmsTxt.valid || input.llmsFullTxt.valid,
      summary: entitySummary,
      breakdown: entityParts,
    },
    {
      id: "citability",
      label: "Citability Structure",
      score: sum(citabilityParts),
      weight: 0.2,
      measured: readable,
      summary: citabilitySummary,
      breakdown: citabilityParts,
    },
  ];

  const overall = clamp(
    categories[0].score * 0.3 +
      categories[1].score * 0.3 +
      categories[2].score * 0.2 +
      categories[3].score * 0.2,
  );

  const reasons: string[] = [];
  if (!readable && input.page.note) reasons.push(input.page.note);
  else if (!readable) reasons.push("The page HTML was not readable.");
  if (!measuredRobots) {
    reasons.push(input.robots.error ?? "robots.txt could not be fetched.");
  }
  const partial = !readable || !measuredRobots;

  return {
    categories,
    overall,
    partial,
    partialReason: partial ? reasons.join(" ") : null,
    recommendations: buildRecommendations({
      ...input,
      html,
      measuredRobots,
      blocked,
      restricted,
    }),
  };
}

function buildRecommendations(input: {
  normalizedUrl: string;
  robots: RobotsReport;
  llmsTxt: LlmsFileReport;
  llmsFullTxt: LlmsFileReport;
  page: PageReport;
  html: HtmlReport | null;
  measuredRobots: boolean;
  blocked: CrawlerCheck[];
  restricted: CrawlerCheck[];
}): Recommendation[] {
  const drafts: Draft[] = [];
  const html = input.html;
  const path = input.robots.testedPath || "/";

  if (!input.page.readable) {
    const status = input.page.httpStatus === null ? "no HTTP status" : `HTTP ${input.page.httpStatus}`;
    drafts.push({
      rank: 1,
      priority: "high",
      title: "Get a readable HTML response before grading the content",
      detail: `${input.normalizedUrl} returned ${status}. ${input.page.note ?? input.page.error ?? "The page HTML was not scored."} robots.txt and llms.txt were still checked. Confirm a normal browser receives the article, then run the audit again.`,
    });
  }

  if (input.measuredRobots && input.blocked.length > 0) {
    const wildcardBlock = input.blocked.every(
      (bot) => bot.source === "wildcard" && bot.matchedRule === "Disallow: /",
    );
    const rules = input.blocked
      .map((bot) => `${bot.token}: ${bot.matchedRule} (${sourcePhrase(bot)})`)
      .join("; ");
    drafts.push({
      rank: 2,
      priority: "high",
      title: wildcardBlock
        ? "The wildcard robots.txt rule blocks live AI search bots"
        : "Unblock the live AI search bots that cannot fetch this URL",
      detail: wildcardBlock
        ? `User-agent: * with Disallow: / blocks every bot that does not have its own group, including ${listTokens(input.blocked)}, on ${path}. Add an explicit Allow for OAI-SearchBot, ChatGPT-User, PerplexityBot, Perplexity-User, Claude-SearchBot, and Claude-User, or narrow the wildcard. Training tokens such as GPTBot can keep a separate Disallow.`
        : `${rules}. These bots fetch pages when an answer is generated. Blocking them keeps ${input.normalizedUrl} out of those live answers. Training bots can stay blocked if that is the policy.`,
    });
  }

  if (input.page.directives.noindex) {
    drafts.push({
      rank: 3,
      priority: "high",
      title: "Remove noindex from this URL",
      detail: `noindex is set${input.page.xRobotsTag ? ` in X-Robots-Tag (${input.page.xRobotsTag})` : ""}${input.page.metaRobots ? ` in meta robots (${input.page.metaRobots})` : ""}. A page marked noindex is a weak candidate for an AI citation.`,
    });
  }

  if (input.page.directives.noai) {
    drafts.push({
      rank: 4,
      priority: "high",
      title: "Remove noai if this page should be usable in AI answers",
      detail: `A noai directive is present on ${input.normalizedUrl}. Leave it only if you intend to refuse AI use of the page.`,
    });
  }

  if (input.page.directives.nosnippet) {
    drafts.push({
      rank: 5,
      priority: "high",
      title: "Allow a snippet on this URL",
      detail: `${input.page.directives.maxSnippet === "0" ? "max-snippet:0" : "nosnippet"} is set. Citation needs a quotable passage, and this directive tells systems not to use one.`,
    });
  }

  if (!input.page.title && input.page.readable) {
    drafts.push({
      rank: 6,
      priority: "high",
      title: "Add a title tag",
      detail: `The HTML for ${input.normalizedUrl} did not include a title.`,
    });
  }

  if (html?.likelyJsShell) {
    drafts.push({
      rank: 7,
      priority: "high",
      title: "Server-render the article body",
      detail: `The initial HTML has ${html.wordCount} visible words and ${html.scriptCount} script tags, and it looks like a JavaScript shell. A crawler that does not run scripts can fetch ${path} and still have nothing to cite.`,
    });
  } else if (html?.likelyChallenge) {
    drafts.push({
      rank: 7,
      priority: "high",
      title: "The fetched HTML looks like a challenge page",
      detail: `The response for ${input.normalizedUrl} has ${html.wordCount} visible words and reads like an access wall or bot check. Confirm the audit saw the article, not an interstitial.`,
    });
  } else if (html && html.wordCount < 120) {
    drafts.push({
      rank: 8,
      priority: "medium",
      title: "Put more of the answer in the first HTML response",
      detail: `The initial HTML has ${html.wordCount} visible words. Thin server HTML gives a model little to quote, even when the browser later paints a full article.`,
    });
  }

  if (html && input.page.canonicalMatches === false) {
    drafts.push({
      rank: 10,
      priority: "medium",
      title: "Align the canonical with the URL you want cited",
      detail: `Canonical is ${input.page.canonical}. The final URL is ${input.page.finalUrl}. Systems may treat the canonical as the page to cite instead of this one.`,
    });
  }

  if (html && html.h1Count === 0) {
    drafts.push({
      rank: 12,
      priority: "medium",
      title: "Add one H1 that states the topic",
      detail: `No H1 was found in the initial HTML of ${path}. Use one heading that says what the page answers.`,
    });
  }

  if (html && html.pageType.id === "homepage") {
    const hasHomepageEntity =
      html.jsonLdTypes.some((type) => isHomepageEntityType(type)) ||
      (html.jsonLdTypes.includes("WebSite") && html.publisher);
    if (!hasHomepageEntity) {
      drafts.push({
        rank: 20,
        priority: "medium",
        title: "Add Organization JSON-LD for the homepage",
        detail: `Detected page type: Homepage. ${
          html.jsonLdTypes.length
            ? `JSON-LD types found: ${html.jsonLdTypes.join(", ")}.`
            : `No JSON-LD types were found on ${input.normalizedUrl}.`
        } Add Organization, Person, or LocalBusiness, and include name, url, logo, and sameAs. Article schema and a publish date are not required on a homepage.`,
      });
    }
  } else if (html && (html.pageType.id === "article" || html.pageType.id === "reference")) {
    if (html.jsonLdTypes.length === 0) {
      drafts.push({
        rank: 20,
        priority: "medium",
        title: "Add Article JSON-LD with a clear type",
        detail: `Detected page type: ${html.pageType.label}. No JSON-LD types were found on ${input.normalizedUrl}. Add Article, NewsArticle, or BlogPosting, and include author, publisher, datePublished, and dateModified.`,
      });
    } else if (!html.jsonLdTypes.some((type) => isArticleSchemaType(type))) {
      drafts.push({
        rank: 20,
        priority: "medium",
        title: "Add Article JSON-LD with a clear type",
        detail: `Detected page type: ${html.pageType.label}. JSON-LD types found: ${html.jsonLdTypes.join(", ")}. Add Article, NewsArticle, or BlogPosting, and include author, publisher, datePublished, and dateModified.`,
      });
    } else if (!html.author) {
      drafts.push({
        rank: 22,
        priority: "medium",
        title: "Name an author in the structured data",
        detail: `JSON-LD types found: ${html.jsonLdTypes.join(", ")}. None of the blocks include an author. A Person or Organization author makes the page a clearer entity.`,
      });
    }
  } else if (html && html.pageType.id === "product") {
    if (!html.jsonLdTypes.some((type) => type === "Product" || type === "ProductGroup" || type === "Offer")) {
      drafts.push({
        rank: 20,
        priority: "medium",
        title: "Add Product JSON-LD with a clear offer",
        detail: `Detected page type: Product Page. ${
          html.jsonLdTypes.length ? `JSON-LD types found: ${html.jsonLdTypes.join(", ")}.` : `No JSON-LD types were found on ${input.normalizedUrl}.`
        } Add Product, and include name, description, brand, and an Offer with price and availability.`,
      });
    }
  } else if (html && html.pageType.id === "local_business") {
    if (!html.jsonLdTypes.some((type) => isHomepageEntityType(type) || type === "LocalBusiness")) {
      drafts.push({
        rank: 20,
        priority: "medium",
        title: "Add LocalBusiness JSON-LD with a name and place",
        detail: `Detected page type: Local Business Page. ${
          html.jsonLdTypes.length ? `JSON-LD types found: ${html.jsonLdTypes.join(", ")}.` : `No JSON-LD types were found on ${input.normalizedUrl}.`
        } Add LocalBusiness, and include name, address, telephone, and url.`,
      });
    }
  } else if (html && html.pageType.id === "scripture") {
    if (html.jsonLdTypes.length === 0) {
      drafts.push({
        rank: 20,
        priority: "medium",
        title: "Name the source text in JSON-LD",
        detail: `Detected page type: Scripture or Source Text. No JSON-LD types were found on ${input.normalizedUrl}. Book, CreativeWork, or WebPage markup can name the work and the publisher. Do not rewrite the source text into marketing bullets.`,
      });
    }
  } else if (html) {
    if (html.jsonLdTypes.length === 0) {
      drafts.push({
        rank: 20,
        priority: "medium",
        title: "Add JSON-LD that matches this page",
        detail: `Detected page type: ${html.pageType.label}. No JSON-LD types were found on ${input.normalizedUrl}. Add WebPage, Product, SoftwareApplication, FAQPage, or another type that matches the page, and name the publisher or brand. Article schema and a publish date are not required.`,
      });
    } else if (!html.jsonLdTypes.some((type) => isGeneralPageSchemaType(type))) {
      drafts.push({
        rank: 20,
        priority: "medium",
        title: "Add JSON-LD that matches this page",
        detail: `Detected page type: ${html.pageType.label}. JSON-LD types found: ${html.jsonLdTypes.join(", ")}. Add WebPage, Product, SoftwareApplication, or FAQPage so the schema matches a landing or tool page.`,
      });
    } else if (!namedPublisher(html)) {
      drafts.push({
        rank: 22,
        priority: "medium",
        title: "Name a publisher or brand in the structured data",
        detail: `JSON-LD types found: ${html.jsonLdTypes.join(", ")}. None of the blocks name a publisher or organization. That makes the page a clearer entity.`,
      });
    }
  }

  if (html && html.pageType.id === "article" && !html.datePublished && !html.publishedTime && !html.hasTimeElement) {
    drafts.push({
      rank: 24,
      priority: "medium",
      title: "Add a visible publish date",
      detail: "No datePublished, article:published_time, or time element was found. Dates help a model tell a current page from a stale one.",
    });
  }

  if (html && html.listCount === 0 && html.tableCount === 0 && html.pageType.id !== "scripture") {
    drafts.push({
      rank: 30,
      priority: "medium",
      title: "Add a list or a table for the facts you want quoted",
      detail: `The main content of ${path} has no lists and no tables. Compact facts are easier to lift into an answer than a long block of prose.`,
    });
  }

  if (html && html.externalDomainCount === 0) {
    drafts.push({
      rank: 32,
      priority: "medium",
      title: "Cite primary sources with outbound links",
      detail: "No links to other domains were found in the main content. Pages that show their sources are easier to defend as a citation.",
    });
  }

  if (input.measuredRobots && input.restricted.length > 0 && input.blocked.length === 0) {
    const sample = input.restricted
      .slice(0, 3)
      .map((bot) => `${bot.token}: ${bot.matchedRule}`)
      .join("; ");
    drafts.push({
      rank: 34,
      priority: "medium",
      title: "Confirm partial robots.txt rules still cover the URLs you want cited",
      detail: `${path} is allowed for ${listTokens(input.restricted)}, but those groups also disallow other paths. ${sample}. Check that the important URLs are on the allowed side.`,
    });
  }

  if (!input.llmsTxt.valid) {
    drafts.push({
      rank: 40,
      priority: "quick_win",
      title: input.llmsTxt.soft404 ? "Replace the HTML response at /llms.txt" : "Publish /llms.txt",
      detail: input.llmsTxt.soft404
        ? `${input.llmsTxt.url} returned HTML (HTTP ${input.llmsTxt.httpStatus ?? "200"}). That usually means a soft 404. Serve a real text or markdown file, or accept that the file is missing.`
        : `${input.llmsTxt.url} came back as ${input.llmsTxt.httpStatus ?? "unavailable"}. A short markdown file with an H1 and links to your best pages is a small clarity win. It does not replace robots.txt or the article.`,
    });
  }

  if (html && html.h1Count > 1) {
    drafts.push({
      rank: 42,
      priority: "quick_win",
      title: "Keep a single H1",
      detail: `This page has ${html.h1Count} H1 elements${html.h1Texts[0] ? `, starting with "${html.h1Texts[0]}"` : ""}. One H1 makes the main topic easier to extract.`,
    });
  }

  if (html && !html.mainPresent && !html.articlePresent) {
    drafts.push({
      rank: 44,
      priority: "quick_win",
      title: "Wrap the content in main or article",
      detail: "The initial HTML has neither a main nor an article element. Those landmarks help an extractor skip the chrome.",
    });
  }

  if (html && input.page.canonicalMatches === null) {
    drafts.push({
      rank: 46,
      priority: "quick_win",
      title: "Add a canonical that points at this URL",
      detail: `No canonical was found on ${input.normalizedUrl}. Add one that matches the URL you want cited.`,
    });
  }

  if (input.page.readable && !input.page.description) {
    drafts.push({
      rank: 48,
      priority: "quick_win",
      title: "Write a meta description that answers the page",
      detail: "No meta description was found. Aim for about 70 to 170 characters that state the answer in one or two sentences.",
    });
  } else if (input.page.description && (input.page.description.length < 70 || input.page.description.length > 170)) {
    drafts.push({
      rank: 49,
      priority: "quick_win",
      title: "Tighten the meta description",
      detail: `The meta description is ${input.page.description.length} characters. A length of about 70 to 170 characters is easier to reuse as a summary.`,
    });
  }

  if (html && html.paragraphCount >= 2 && html.conciseParagraphCount === 0) {
    drafts.push({
      rank: 50,
      priority: "quick_win",
      title: "Break long paragraphs into answer-sized ones",
      detail: `The page has ${html.paragraphCount} paragraphs and none in the 20 to 80 word range. Shorter paragraphs are easier to quote cleanly.`,
    });
  }

  if (html && (html.author || html.publisher) && !html.sameAs) {
    drafts.push({
      rank: 52,
      priority: "quick_win",
      title: "Add sameAs links for the author or publisher",
      detail: "JSON-LD names an entity but has no sameAs URL. Official profile links make the entity easier to match.",
    });
  }

  if (html && html.pageType.id === "article" && html.datePublished && !html.dateModified && !html.modifiedTime) {
    drafts.push({
      rank: 54,
      priority: "quick_win",
      title: "Add dateModified when the page is updated",
      detail: "A publish date is present, but no dateModified or article:modified_time was found.",
    });
  }

  const trainingBlocked = input.robots.trainingBots.filter((bot) => bot.status === "blocked");
  if (input.measuredRobots && input.blocked.length === 0 && trainingBlocked.length > 0) {
    drafts.push({
      rank: 60,
      priority: "quick_win",
      title: "Keep the split between training bots and search bots",
      detail: `Live search bots are not blocked on ${path}. ${listTokens(trainingBlocked)} ${trainingBlocked.length === 1 ? "is" : "are"} blocked for training or bulk crawl. That split is a sound default. GPTBot and OAI-SearchBot are different tokens, so keep both groups when you edit robots.txt.`,
    });
  }

  drafts.sort((a, b) => a.rank - b.rank);
  const picked: Recommendation[] = [];
  const seen = new Set<string>();
  for (const draft of drafts) {
    if (seen.has(draft.title)) continue;
    seen.add(draft.title);
    picked.push({ priority: draft.priority, title: draft.title, detail: draft.detail });
    if (picked.length === 6) break;
  }

  const fillers: { priority: RecommendationPriority; title: string; detail: string }[] = [
    {
      priority: "quick_win",
      title: "Keep live search bots allowed",
      detail:
        "OAI-SearchBot, ChatGPT-User, PerplexityBot, Perplexity-User, Claude-SearchBot, and Claude-User are the tokens that affect live citations. Check them again the next time robots.txt changes.",
    },
    {
      priority: "quick_win",
      title: "Re-run this check after the next template change",
      detail: `Fetch access and citation structure drift apart. ${input.normalizedUrl} should be checked again after a redesign, a robots.txt edit, or a CMS update.`,
    },
    {
      priority: "quick_win",
      title: "Treat llms-full.txt as optional",
      detail: input.llmsTxt.valid
        ? "llms.txt is already in place. Add llms-full.txt only if you want a longer markdown companion on the same origin."
        : "A missing llms-full.txt is optional. Fix llms.txt and the article HTML first.",
    },
  ];

  for (const filler of fillers) {
    if (picked.length >= 3) break;
    if (picked.some((item) => item.title === filler.title)) continue;
    picked.push(filler);
  }

  return picked.slice(0, 6);
}

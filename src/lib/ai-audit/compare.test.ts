import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CRAWLERS } from "./crawlers";
import { blockedSideLabel, buildComparison, comparisonToMarkdown, htmlFetchCallout, pillarDeltaLabel } from "./compare";
import { sameAuditPage } from "./identity";
import { detectPageType } from "./page-type";
import type { AuditReport, CrawlerCheck, CrawlerStatus, HtmlReport, LlmsFileReport, PageReport, ScoreCategory } from "./types";

const EM_DASH = new RegExp(String.fromCharCode(0x2014));

function bots(overrides: Record<string, CrawlerStatus> = {}): { searchBots: CrawlerCheck[]; trainingBots: CrawlerCheck[] } {
  const all = CRAWLERS.map((def) => ({
    token: def.token,
    label: def.label,
    category: def.category,
    status: overrides[def.token] ?? "allowed",
    matchedRule: overrides[def.token] === "blocked" ? "Disallow: /" : "Allow: /",
    source: "explicit" as const,
  }));
  return {
    searchBots: all.filter((bot) => bot.category === "search"),
    trainingBots: all.filter((bot) => bot.category === "training"),
  };
}

function llms(valid: boolean): LlmsFileReport {
  return {
    url: "https://example.com/llms.txt",
    httpStatus: valid ? 200 : 404,
    contentType: valid ? "text/plain" : null,
    valid,
    soft404: false,
    lineCount: valid ? 12 : 0,
    linkCount: valid ? 3 : 0,
    h1: valid ? "Example" : null,
    error: null,
  };
}

function html(partial: Partial<HtmlReport> = {}): HtmlReport {
  return {
    wordCount: 400,
    mainPresent: true,
    articlePresent: true,
    h1Count: 1,
    h1Texts: ["Example"],
    h2Count: 2,
    h3Count: 1,
    likelyJsShell: false,
    likelyChallenge: false,
    scriptCount: 1,
    ogType: "article",
    pageType: {
      id: "article",
      label: "Article / Blog Post",
      reason: "JSON-LD includes Article.",
    },
    jsonLdTypes: ["Article", "Person"],
    jsonLdBlocks: 1,
    jsonLdParseErrors: 0,
    author: true,
    datePublished: true,
    dateModified: false,
    publisher: true,
    sameAs: false,
    listCount: 2,
    tableCount: 0,
    externalDomains: ["example.org"],
    externalDomainCount: 1,
    hasTimeElement: true,
    publishedTime: "2026-12-01",
    modifiedTime: null,
    paragraphCount: 4,
    conciseParagraphCount: 2,
    numberCount: 3,
    ...partial,
  };
}

function report(options: {
  url: string;
  score: number;
  partial?: boolean;
  statuses?: Record<string, CrawlerStatus>;
  html?: HtmlReport | null;
  llmsValid?: boolean;
  readable?: boolean;
}): AuditReport {
  const grouped = bots(options.statuses);
  const readable = options.readable ?? options.html !== null;
  const page: PageReport = {
    requestedUrl: options.url,
    finalUrl: options.url,
    httpStatus: readable ? 200 : 403,
    redirectCount: 0,
    responseTimeMs: 80,
    contentType: "text/html",
    truncated: false,
    error: null,
    note: readable ? null : "The page HTML returned HTTP 403.",
    readable,
    xRobotsTag: null,
    metaRobots: null,
    metaGooglebot: null,
    directives: { noindex: false, nosnippet: false, noai: false, noimageai: false, maxSnippet: null },
    canonical: options.url,
    canonicalMatches: true,
    title: "Example",
    description: "A page worth citing in an AI answer, with enough detail to quote.",
  };
  const categories: ScoreCategory[] = [
    {
      id: "crawl",
      label: "AI Search Crawl Access",
      score: options.score,
      weight: 0.3,
      measured: true,
      summary: "Crawl",
      breakdown: [{ label: "Live search bots", points: options.score, max: 100, detail: "bots" }],
    },
    {
      id: "extractability",
      label: "Server-Side Extractability",
      score: options.score,
      weight: 0.3,
      measured: readable,
      summary: "Extract",
      breakdown: [],
    },
    {
      id: "entity",
      label: "Entity & Schema Clarity",
      score: options.score,
      weight: 0.2,
      measured: readable,
      summary: "Entity",
      breakdown: [
        { label: "JSON-LD type", points: 30, max: 30, detail: "types" },
        { label: "Attribution", points: 20, max: 25, detail: "author" },
        { label: "Dates", points: 12, max: 20, detail: "dates" },
        { label: "llms.txt", points: options.llmsValid === false ? 0 : 18, max: 25, detail: "llms" },
      ],
    },
    {
      id: "citability",
      label: "Citability Structure",
      score: options.score,
      weight: 0.2,
      measured: readable,
      summary: "Cite",
      breakdown: [],
    },
  ];
  return {
    ok: true,
    version: 1,
    input: options.url,
    normalizedUrl: options.url,
    fetchedAt: "2026-12-17T00:00:00.000Z",
    userAgent: "SnketDesaiAIAudit/1.0 (+https://www.snketdesai.com/ai-search-measurement-kit)",
    scores: {
      overall: options.score,
      partial: options.partial ?? !readable,
      partialReason: readable ? null : "The page HTML was not readable.",
      formula: "overall = round(crawl * 0.30 + extractability * 0.30 + entity * 0.20 + citability * 0.20)",
      categories,
    },
    recommendations: [],
    robots: {
      url: "https://example.com/robots.txt",
      httpStatus: 200,
      found: true,
      error: null,
      sitemaps: [],
      testedPath: "/",
      ...grouped,
    },
    llms: {
      llmsTxt: llms(options.llmsValid !== false),
      llmsFullTxt: { ...llms(false), url: "https://example.com/llms-full.txt" },
    },
    page,
    pageType:
      options.html === null
        ? detectPageType({
            url: options.url,
            ogType: null,
            jsonLdTypes: [],
            articlePresent: false,
            hasDateSignal: false,
          })
        : (options.html ?? html()).pageType,
    html: options.html === undefined ? html() : options.html,
  };
}

describe("competitor diff", () => {
  it("treats www and a trailing slash as the same page", () => {
    assert.equal(sameAuditPage(new URL("https://www.snketdesai.com"), new URL("https://snketdesai.com/")), true);
    assert.equal(sameAuditPage(new URL("https://snketdesai.com/a"), new URL("https://snketdesai.com/b")), false);
  });

  it("scores a lead, a bot gap, and 13 crawler rows without an em dash", () => {
    const yours = report({
      url: "https://www.snketdesai.com/",
      score: 71,
      statuses: { "OAI-SearchBot": "blocked", PerplexityBot: "blocked" },
      llmsValid: false,
      html: html({ wordCount: 280, listCount: 0, jsonLdTypes: [], author: false, numberCount: 1 }),
    });
    const competitor = report({
      url: "https://spoteasy.com/",
      score: 84,
      html: html({
        wordCount: 1420,
        listCount: 3,
        jsonLdTypes: ["Article", "Person", "FAQPage"],
        numberCount: 8,
      }),
    });
    const comparison = buildComparison(yours, competitor);
    assert.equal(comparison.scoreDelta, -13);
    assert.equal(comparison.winner, "competitor");
    assert.equal(comparison.crawlerDiffs.length, 13);
    assert.equal(comparison.crawlerDiffs.filter((row) => row.token === "OAI-SearchBot")[0]?.differs, true);
    assert.equal(comparison.categoryDeltas.length, 5);
    assert.equal(comparison.categoryDeltas[1]?.label, "/llms.txt & Discovery");
    const botGap = comparison.priorityGaps.find((gap) => gap.title === "Competitor search bots can fetch the page");
    assert.ok(botGap);
    assert.match(botGap.detail, /OAI-SearchBot/);
    assert.match(botGap.detail, /PerplexityBot/);
    assert.match(comparison.priorityGaps.map((gap) => gap.detail).join(" "), /1,420/);
    const markdown = comparisonToMarkdown(comparison, {
      columnTitle: "Why What's Fetched Isn't Always Cited In AI Search",
      columnHref: "https://www.mediapost.com/publications/article/420087/why-whats-fetched-isnt-always-cited-in-ai-sear.html",
      toolUrl: "https://www.snketdesai.com/ai-competitor-diff",
    });
    assert.equal(EM_DASH.test(markdown), false);
    for (const gap of comparison.priorityGaps) {
      assert.equal(EM_DASH.test(gap.title + gap.detail), false);
    }
    assert.match(markdown, /Snket Desai, Director of SEO, Spot Easy/);
    assert.match(markdown, /Detected page type/);
  });

  it("does not treat a missing publish date as a gap when both pages are homepages", () => {
    const homepageType = {
      id: "homepage" as const,
      label: "Homepage",
      reason: "The URL path is the site root, so this audit treats the page as a homepage.",
    };
    const yours = report({
      url: "https://example.com/",
      score: 70,
      html: html({
        pageType: homepageType,
        ogType: "website",
        jsonLdTypes: ["Organization"],
        datePublished: false,
        publishedTime: null,
        hasTimeElement: false,
      }),
    });
    const competitor = report({
      url: "https://competitor.example/",
      score: 72,
      html: html({
        pageType: homepageType,
        ogType: "website",
        jsonLdTypes: ["Organization", "WebSite"],
        datePublished: true,
        publishedTime: "2026-12-01",
        hasTimeElement: true,
      }),
    });
    const comparison = buildComparison(yours, competitor);
    assert.equal(
      comparison.priorityGaps.some((gap) => gap.title.includes("publish date")),
      false,
    );
    const markdown = comparisonToMarkdown(comparison, {
      columnTitle: "Why What's Fetched Isn't Always Cited In AI Search",
      columnHref: "https://www.mediapost.com/publications/article/420087/why-whats-fetched-isnt-always-cited-in-ai-sear.html",
      toolUrl: "https://www.snketdesai.com/ai-search-measurement-kit",
    });
    assert.match(markdown, /Detected page type: you Homepage; competitor Homepage/);
    assert.match(markdown, /Publish date: you Not required/);
    assert.equal(EM_DASH.test(markdown), false);
  });

  it("calls an equal overall score a tie", () => {
    const left = report({ url: "https://example.com/a", score: 50 });
    const right = report({ url: "https://example.com/b", score: 50 });
    const comparison = buildComparison(left, right);
    assert.equal(comparison.winner, "tie");
    assert.equal(comparison.scoreDelta, 0);
    assert.match(comparison.verdict, /tied/);
    const extract = comparison.categoryDeltas.find((row) => row.id === "extractability");
    assert.equal(extract?.yourMeasured, true);
    assert.equal(extract?.competitorMeasured, true);
    assert.equal(extract?.yourBlockReason, undefined);
    assert.equal(pillarDeltaLabel(extract!), "0");
    assert.equal(htmlFetchCallout(comparison), null);
  });

  it("keeps the measured pillar score when the other HTML fetch is blocked", () => {
    const meta = {
      columnTitle: "Why What's Fetched Isn't Always Cited In AI Search",
      columnHref: "https://www.mediapost.com/publications/article/420087/why-whats-fetched-isnt-always-cited-in-ai-sear.html",
      toolUrl: "https://www.snketdesai.com/ai-search-measurement-kit",
    };
    const yours = report({
      url: "https://www.spoteasy.com/",
      score: 85,
      readable: true,
    });
    const competitor = report({
      url: "https://www.apartments.com/",
      score: 12,
      readable: false,
      html: null,
    });
    const comparison = buildComparison(yours, competitor);
    const extract = comparison.categoryDeltas.find((row) => row.id === "extractability");
    const schema = comparison.categoryDeltas.find((row) => row.id === "entity");
    const cite = comparison.categoryDeltas.find((row) => row.id === "citability");
    const crawl = comparison.categoryDeltas.find((row) => row.id === "crawl");
    assert.equal(extract?.yours, 85);
    assert.equal(extract?.yourMeasured, true);
    assert.equal(extract?.competitorMeasured, false);
    assert.equal(extract?.competitorBlockReason, "HTTP 403");
    assert.equal(extract?.yourBlockReason, undefined);
    assert.equal(extract?.measured, false);
    assert.equal(schema?.yourMeasured, true);
    assert.equal(schema?.competitorMeasured, false);
    assert.equal(cite?.yourMeasured, true);
    assert.equal(cite?.yours, 85);
    assert.equal(cite?.competitorBlockReason, "HTTP 403");
    assert.equal(crawl?.yourMeasured, true);
    assert.equal(crawl?.competitorMeasured, true);
    assert.equal(blockedSideLabel(extract?.competitorBlockReason), "Blocked (403)");
    assert.equal(pillarDeltaLabel(extract!), "Blocked");
    const note = htmlFetchCallout(comparison);
    assert.equal(
      note,
      "Competitor HTML returned HTTP 403 (firewall/bot protection blocked direct page fetch, so only robots.txt and /llms.txt could be scored for that site. Your site's scores are still shown.)",
    );
    const markdown = comparisonToMarkdown(comparison, meta);
    assert.equal(EM_DASH.test(markdown), false);
    assert.match(markdown, /AI Search Crawler Access: you 85, competitor 12, delta \+73/);
    assert.match(markdown, /SSR Extractability & Content Depth: you 85, competitor Blocked \(HTTP 403\), delta Blocked/);
    assert.match(markdown, /Citability & Attribution Signals: you 85, competitor Blocked \(HTTP 403\), delta Blocked/);
    assert.match(markdown, /Competitor HTML returned HTTP 403/);
    assert.doesNotMatch(markdown, /Extractability & Content Depth: you n\/a/);

    const flipped = buildComparison(competitor, yours);
    const flippedCite = flipped.categoryDeltas.find((row) => row.id === "citability");
    assert.equal(flippedCite?.yourMeasured, false);
    assert.equal(flippedCite?.yourBlockReason, "HTTP 403");
    assert.equal(flippedCite?.competitorMeasured, true);
    assert.equal(flippedCite?.competitor, 85);
    const flippedMarkdown = comparisonToMarkdown(flipped, meta);
    assert.match(flippedMarkdown, /Citability & Attribution Signals: you Blocked \(HTTP 403\), competitor 85, delta Blocked/);
    assert.match(flippedMarkdown, /Your HTML returned HTTP 403/);
    assert.equal(EM_DASH.test(flippedMarkdown), false);

    const unreachable = report({
      url: "https://example.com/down",
      score: 0,
      readable: false,
      html: null,
    });
    unreachable.page.httpStatus = null;
    const missed = buildComparison(yours, unreachable);
    const missedRow = missed.categoryDeltas.find((row) => row.id === "extractability");
    assert.equal(missedRow?.competitorBlockReason, "Fetch failed");
    assert.equal(blockedSideLabel(missedRow?.competitorBlockReason), "Unreachable");
    assert.equal(pillarDeltaLabel(missedRow!), "--");
    assert.match(htmlFetchCallout(missed) ?? "", /Unreachable/);
    assert.equal(EM_DASH.test(htmlFetchCallout(missed) ?? ""), false);
  });
});

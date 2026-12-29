import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeHtml, countWords } from "./html";
import { auditToMarkdown } from "./markdown";
import { evaluateCrawlers } from "./robots";
import { scoreAudit } from "./score";
import { assertPublicUrl, isBlockedIp, normalizeAuditUrl, AuditInputError } from "./ssrf";
import type { AuditReport, HtmlReport, PageReport, RobotsReport } from "./types";

const EM_DASH = new RegExp(String.fromCharCode(0x2014));

describe("ssrf", () => {
  it("prepends https for a bare domain", () => {
    const url = normalizeAuditUrl("spoteasy.com");
    assert.equal(url.href, "https://spoteasy.com/");
  });

  it("keeps an explicit http URL", () => {
    const url = normalizeAuditUrl("http://example.com/a");
    assert.equal(url.href, "http://example.com/a");
  });

  it("rejects non-http protocols", () => {
    assert.throws(() => normalizeAuditUrl("file:///etc/passwd"), AuditInputError);
    assert.throws(() => normalizeAuditUrl("javascript:alert(1)"), AuditInputError);
  });

  it("blocks private, loopback, link-local, and CGNAT addresses", () => {
    const blocked = [
      "127.0.0.1",
      "127.8.8.8",
      "10.1.2.3",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.20",
      "169.254.169.254",
      "100.64.0.1",
      "100.127.255.255",
      "0.0.0.0",
      "255.255.255.255",
      "224.0.0.1",
      "::1",
      "fc00::1",
      "fd12:3456::1",
      "fe80::1",
      "::ffff:127.0.0.1",
      "::ffff:169.254.169.254",
    ];
    for (const ip of blocked) {
      assert.equal(isBlockedIp(ip), true, ip);
    }
  });

  it("allows public addresses", () => {
    const allowed = ["8.8.8.8", "1.1.1.1", "172.15.255.255", "172.32.0.1", "100.63.255.255", "100.128.0.1", "11.0.0.1"];
    for (const ip of allowed) {
      assert.equal(isBlockedIp(ip), false, ip);
    }
    assert.equal(isBlockedIp("2001:4860:4860::8888"), false);
  });

  it("rejects loopback, metadata, and local names before fetch", async () => {
    const cases = [
      "http://127.0.0.1/",
      "http://127.0.0.1:80/latest/meta-data",
      "http://169.254.169.254/latest/meta-data",
      "http://[::1]/",
      "http://10.0.0.5/",
      "http://192.168.0.8/",
      "http://localhost/",
      "http://printer.local/",
      "http://metadata.google.internal/",
      "http://2130706433/",
    ];
    for (const raw of cases) {
      const url = normalizeAuditUrl(raw);
      await assert.rejects(() => assertPublicUrl(url), AuditInputError, raw);
    }
  });
});

describe("robots", () => {
  const body = [
    "User-agent: *",
    "Disallow: /account",
    "Allow: /account/public",
    "",
    "User-agent: GPTBot",
    "Disallow: /",
    "",
    "User-agent: OAI-SearchBot",
    "Allow: /",
    "",
    "Sitemap: https://example.com/sitemap.xml",
  ].join("\n");

  it("uses explicit groups before the wildcard and longest match", () => {
    const blog = evaluateCrawlers(body, new URL("https://example.com/blog"));
    const byToken = Object.fromEntries(blog.bots.map((bot) => [bot.token, bot]));
    assert.equal(byToken.GPTBot?.status, "blocked");
    assert.equal(byToken.GPTBot?.source, "explicit");
    assert.equal(byToken.GPTBot?.matchedRule, "Disallow: /");
    assert.equal(byToken["OAI-SearchBot"]?.status, "allowed");
    assert.equal(byToken["OAI-SearchBot"]?.source, "explicit");
    assert.equal(byToken.PerplexityBot?.source, "wildcard");
    assert.equal(byToken.PerplexityBot?.status, "allowed");
    assert.match(byToken.PerplexityBot?.matchedRule ?? "", /also Disallow: \/account/);
    assert.equal(blog.sitemaps[0], "https://example.com/sitemap.xml");

    const secret = evaluateCrawlers(body, new URL("https://example.com/account/secret"));
    const secretBot = Object.fromEntries(secret.bots.map((bot) => [bot.token, bot]));
    assert.equal(secretBot.PerplexityBot?.status, "blocked");
    assert.match(secretBot.PerplexityBot?.matchedRule ?? "", /Disallow: \/account/);

    const opened = evaluateCrawlers(body, new URL("https://example.com/account/public/page"));
    const openedBot = Object.fromEntries(opened.bots.map((bot) => [bot.token, bot]));
    assert.equal(openedBot.PerplexityBot?.status, "allowed");
    assert.match(openedBot.PerplexityBot?.matchedRule ?? "", /Allow: \/account\/public/);
    assert.match(openedBot.PerplexityBot?.matchedRule ?? "", /also Disallow: \/account/);
  });

  it("scores crawl access from the audited URL, not from other disallowed paths", () => {
    const wiki = [
      "User-agent: *",
      "Disallow: /w/",
      "Disallow: /api/",
      "Disallow: /trap/",
    ].join("\n");
    const result = evaluateCrawlers(wiki, new URL("https://en.wikipedia.org/wiki/PageRank"));
    const search = result.bots.filter((bot) => bot.category === "search");
    assert.equal(search.every((bot) => bot.status === "allowed"), true);
    assert.match(search[0]?.matchedRule ?? "", /also Disallow: \/w\//);
  });

  it("lets an equal-length Allow win", () => {
    const rules = ["User-agent: *", "Disallow: /page", "Allow: /page"].join("\n");
    const result = evaluateCrawlers(rules, new URL("https://example.com/page"));
    assert.equal(result.bots[0]?.status, "allowed");
    assert.equal(result.bots[0]?.matchedRule, "Allow: /page");
  });

  it("falls back to not specified when no groups exist", () => {
    const result = evaluateCrawlers("# nothing here\n", new URL("https://example.com/"));
    assert.equal(result.bots.every((bot) => bot.status === "not_specified"), true);
  });
});

describe("html and score", () => {
  const html = `<!doctype html>
    <html><head>
      <title>Fetched and cited</title>
      <meta name="description" content="A concise explanation of why a fetch is not the same thing as a citation in AI search answers.">
      <link rel="canonical" href="https://example.com/article">
      <meta name="robots" content="index, follow">
      <meta property="article:published_time" content="2026-12-01">
    </head><body>
      <script type="application/ld+json">
        {"@context":"https://schema.org","@type":"Article","headline":"Fetched and cited","author":{"@type":"Person","name":"Snket Desai"},"datePublished":"2026-12-01","dateModified":"2026-12-14","publisher":{"@type":"Organization","name":"Spot Easy","sameAs":"https://spoteasy.com"}}
      </script>
      <script>var hidden = "one two three four five six";</script>
      <main><article>
        <h1>Fetched and cited</h1>
        <p>Models can fetch a page and still fail to cite it when the first HTML response is thin or unstructured for readers.</p>
        <h2>What to check</h2>
        <ul><li>Robots</li><li>HTML</li></ul>
        <table><tr><td>Signal</td></tr></table>
        <p>See the primary source at <a href="https://www.mediapost.com/publications/article/420087/why-whats-fetched-isnt-always-cited-in-ai-sear.html">MediaPost</a> for the argument.</p>
      </article></main>
    </body></html>`;

  it("counts visible words and JSON-LD without script text", () => {
    const report = analyzeHtml(html, "https://example.com/article");
    assert.ok(report.wordCount > 20);
    assert.ok(report.wordCount < 80);
    assert.equal(countWords("one two"), 2);
    assert.equal(report.h1Count, 1);
    assert.equal(report.likelyJsShell, false);
    assert.ok(report.jsonLdTypes.includes("Article"));
    assert.equal(report.author, true);
    assert.equal(report.datePublished, true);
    assert.equal(report.publisher, true);
    assert.equal(report.sameAs, true);
    assert.equal(report.listCount, 1);
    assert.equal(report.tableCount, 1);
    assert.ok(report.externalDomains.includes("mediapost.com"));
  });

  it("counts outbound citations from main content, not the footer", () => {
    const page = `<!doctype html><html><body>
      <nav><a href="https://fr.wikipedia.org/wiki/PageRank">Francais</a></nav>
      <main><article>
        <h1>Fetched and cited</h1>
        <p>See the primary source at <a href="https://www.mediapost.com/example">MediaPost</a>.</p>
      </article></main>
      <footer><a href="https://twitter.com/example">Twitter</a></footer>
    </body></html>`;
    const report = analyzeHtml(page, "https://example.com/article");
    assert.ok(report.externalDomains.includes("mediapost.com"));
    assert.equal(report.externalDomains.includes("twitter.com"), false);
    assert.equal(report.externalDomains.includes("fr.wikipedia.org"), false);
  });

  it("flags a JavaScript shell", () => {
    const shell = `<html><body><div id="root"></div><script src="/a.js"></script><script src="/b.js"></script><script src="/c.js"></script></body></html>`;
    const report = analyzeHtml(shell, "https://example.com/");
    assert.equal(report.likelyJsShell, true);
    assert.ok(report.wordCount < 100);
  });

  it("returns 3 to 6 recommendations and no em dashes", () => {
    const analyzed = analyzeHtml(html, "https://example.com/article");
    const robots: RobotsReport = {
      url: "https://example.com/robots.txt",
      httpStatus: 200,
      found: true,
      error: null,
      sitemaps: [],
      testedPath: "/article",
      searchBots: evaluateCrawlers("User-agent: *\nAllow: /\n", new URL("https://example.com/article")).bots.filter(
        (bot) => bot.category === "search",
      ),
      trainingBots: evaluateCrawlers("User-agent: GPTBot\nDisallow: /\nUser-agent: *\nAllow: /\n", new URL("https://example.com/article")).bots.filter(
        (bot) => bot.category === "training",
      ),
    };
    const page: PageReport = {
      requestedUrl: "https://example.com/article",
      finalUrl: "https://example.com/article",
      httpStatus: 200,
      redirectCount: 0,
      responseTimeMs: 120,
      contentType: "text/html",
      truncated: false,
      error: null,
      note: null,
      readable: true,
      xRobotsTag: null,
      metaRobots: "index, follow",
      metaGooglebot: null,
      directives: { noindex: false, nosnippet: false, noai: false, noimageai: false, maxSnippet: null },
      canonical: "https://example.com/article",
      canonicalMatches: true,
      title: "Fetched and cited",
      description: "A concise explanation of why a fetch is not the same thing as a citation in AI search answers.",
    };
    const scored = scoreAudit({
      normalizedUrl: page.finalUrl ?? page.requestedUrl,
      robots,
      llmsTxt: {
        url: "https://example.com/llms.txt",
        httpStatus: 404,
        contentType: null,
        valid: false,
        soft404: false,
        lineCount: 0,
        linkCount: 0,
        h1: null,
        error: null,
      },
      llmsFullTxt: {
        url: "https://example.com/llms-full.txt",
        httpStatus: 404,
        contentType: null,
        valid: false,
        soft404: false,
        lineCount: 0,
        linkCount: 0,
        h1: null,
        error: null,
      },
      page,
      html: analyzed,
    });
    assert.ok(scored.recommendations.length >= 3 && scored.recommendations.length <= 6);
    assert.ok(scored.overall >= 0 && scored.overall <= 100);
    for (const category of scored.categories) {
      assert.ok(category.score >= 0 && category.score <= 100);
      assert.equal(EM_DASH.test(category.summary), false);
    }
    for (const item of scored.recommendations) {
      assert.equal(EM_DASH.test(item.title + item.detail), false);
    }

    const report = fakeReport(scored, robots, page, analyzed);
    const markdown = auditToMarkdown(report, {
      columnTitle: "Why What's Fetched Isn't Always Cited In AI Search",
      columnHref: "https://www.mediapost.com/publications/article/420087/why-whats-fetched-isnt-always-cited-in-ai-sear.html",
      toolUrl: "https://www.snketdesai.com/ai-search-measurement-kit",
    });
    assert.equal(EM_DASH.test(markdown), false);
    assert.match(markdown, /Snket Desai, Director of SEO, Spot Easy/);
    assert.match(markdown, /Detected page type: Article \/ Blog Post/);
  });

  it("scores a homepage on Organization schema without an Article or publish-date penalty", () => {
    const homepageHtml = `<!doctype html>
      <html><head>
        <title>Example</title>
        <meta name="description" content="Example builds local tools for operators who need a clear answer in the first HTML response.">
        <link rel="canonical" href="https://example.com/">
        <meta property="og:type" content="website">
        <script type="application/ld+json">
          {"@context":"https://schema.org","@type":"Organization","name":"Example","url":"https://example.com/","sameAs":"https://www.linkedin.com/company/example"}
        </script>
      </head><body>
        <main>
          <h1>Example</h1>
          <p>Example ships a public homepage that names the organization and links to the product pages a crawler should fetch next.</p>
        </main>
      </body></html>`;
    const analyzed = analyzeHtml(homepageHtml, "https://example.com/");
    assert.equal(analyzed.pageType.id, "homepage");
    const scored = scoreFixture("https://example.com/", "/", analyzed, "Example", "Example builds local tools for operators who need a clear answer in the first HTML response.");
    const entity = scored.categories.find((category) => category.id === "entity");
    const type = entity?.breakdown.find((item) => item.label === "JSON-LD type");
    const dates = entity?.breakdown.find((item) => item.label === "Dates");
    const detected = entity?.breakdown.find((item) => item.label === "Detected page type");
    assert.equal(type?.points, 30);
    assert.equal(dates?.points, 20);
    assert.match(dates?.detail ?? "", /not required/);
    assert.match(detected?.detail ?? "", /Homepage/);
    assert.match(entity?.summary ?? "", /Detected page type: Homepage/);
    const titles = scored.recommendations.map((item) => item.title).join(" ");
    assert.doesNotMatch(titles, /Article JSON-LD/);
    assert.doesNotMatch(titles, /publish date/);
    for (const item of scored.recommendations) {
      assert.equal(EM_DASH.test(item.title + item.detail), false);
    }
  });

  it("still requires Article schema and a publish date on a blog post", () => {
    const articleHtml = `<!doctype html>
      <html><head>
        <title>Fetched and cited</title>
        <meta name="description" content="A concise explanation of why a fetch is not the same thing as a citation in AI search answers.">
        <link rel="canonical" href="https://example.com/blog/fetched-and-cited">
        <meta property="og:type" content="article">
      </head><body>
        <main><article>
          <h1>Fetched and cited</h1>
          <p>Models can fetch a page and still fail to cite it when the first HTML response is thin or unstructured for readers.</p>
        </article></main>
      </body></html>`;
    const analyzed = analyzeHtml(articleHtml, "https://example.com/blog/fetched-and-cited");
    assert.equal(analyzed.pageType.id, "article");
    const scored = scoreFixture(
      "https://example.com/blog/fetched-and-cited",
      "/blog/fetched-and-cited",
      analyzed,
      "Fetched and cited",
      "A concise explanation of why a fetch is not the same thing as a citation in AI search answers.",
    );
    const entity = scored.categories.find((category) => category.id === "entity");
    const type = entity?.breakdown.find((item) => item.label === "JSON-LD type");
    const dates = entity?.breakdown.find((item) => item.label === "Dates");
    assert.equal(type?.points, 0);
    assert.equal(dates?.points, 0);
    const titles = scored.recommendations.map((item) => item.title);
    assert.ok(titles.includes("Add Article JSON-LD with a clear type"));
    assert.ok(titles.includes("Add a visible publish date"));
  });

  it("does not penalize a general landing page for missing Article schema or a publish date", () => {
    const landingHtml = `<!doctype html>
      <html><head>
        <title>Pricing</title>
        <meta name="description" content="Pricing for the Example toolkit, with the plan names and limits a buyer can quote from the first HTML.">
        <link rel="canonical" href="https://example.com/pricing">
        <meta property="og:type" content="website">
        <script type="application/ld+json">
          {"@context":"https://schema.org","@type":"WebPage","name":"Pricing","publisher":{"@type":"Organization","name":"Example"}}
        </script>
      </head><body>
        <main>
          <h1>Pricing</h1>
          <p>The pricing page lists the plans, the seat limits, and the support window so a model can quote a specific offer.</p>
        </main>
      </body></html>`;
    const analyzed = analyzeHtml(landingHtml, "https://example.com/pricing");
    assert.equal(analyzed.pageType.id, "other");
    const scored = scoreFixture(
      "https://example.com/pricing",
      "/pricing",
      analyzed,
      "Pricing",
      "Pricing for the Example toolkit, with the plan names and limits a buyer can quote from the first HTML.",
    );
    const entity = scored.categories.find((category) => category.id === "entity");
    const type = entity?.breakdown.find((item) => item.label === "JSON-LD type");
    const dates = entity?.breakdown.find((item) => item.label === "Dates");
    assert.equal(type?.points, 30);
    assert.equal(dates?.points, 20);
    const titles = scored.recommendations.map((item) => item.title).join(" ");
    assert.doesNotMatch(titles, /Article JSON-LD/);
    assert.doesNotMatch(titles, /publish date/);
  });
});

function scoreFixture(
  url: string,
  path: string,
  analyzed: HtmlReport,
  title: string,
  description: string,
) {
  const robots: RobotsReport = {
    url: "https://example.com/robots.txt",
    httpStatus: 200,
    found: true,
    error: null,
    sitemaps: [],
    testedPath: path,
    searchBots: evaluateCrawlers("User-agent: *\nAllow: /\n", new URL(url)).bots.filter((bot) => bot.category === "search"),
    trainingBots: evaluateCrawlers("User-agent: GPTBot\nDisallow: /\nUser-agent: *\nAllow: /\n", new URL(url)).bots.filter(
      (bot) => bot.category === "training",
    ),
  };
  const page: PageReport = {
    requestedUrl: url,
    finalUrl: url,
    httpStatus: 200,
    redirectCount: 0,
    responseTimeMs: 120,
    contentType: "text/html",
    truncated: false,
    error: null,
    note: null,
    readable: true,
    xRobotsTag: null,
    metaRobots: "index, follow",
    metaGooglebot: null,
    directives: { noindex: false, nosnippet: false, noai: false, noimageai: false, maxSnippet: null },
    canonical: url,
    canonicalMatches: true,
    title,
    description,
  };
  return scoreAudit({
    normalizedUrl: url,
    robots,
    llmsTxt: {
      url: "https://example.com/llms.txt",
      httpStatus: 404,
      contentType: null,
      valid: false,
      soft404: false,
      lineCount: 0,
      linkCount: 0,
      h1: null,
      error: null,
    },
    llmsFullTxt: {
      url: "https://example.com/llms-full.txt",
      httpStatus: 404,
      contentType: null,
      valid: false,
      soft404: false,
      lineCount: 0,
      linkCount: 0,
      h1: null,
      error: null,
    },
    page,
    html: analyzed,
  });
}

function fakeReport(
  scored: ReturnType<typeof scoreAudit>,
  robots: RobotsReport,
  page: PageReport,
  html: HtmlReport,
): AuditReport {
  return {
    ok: true,
    version: 1,
    input: page.requestedUrl ?? "",
    normalizedUrl: page.finalUrl ?? "",
    fetchedAt: "2026-12-17T00:00:00.000Z",
    userAgent: "SnketDesaiAIAudit/1.0 (+https://www.snketdesai.com/ai-search-measurement-kit)",
    scores: {
      overall: scored.overall,
      partial: scored.partial,
      partialReason: scored.partialReason,
      formula: "overall = round(crawl * 0.30 + extractability * 0.30 + entity * 0.20 + citability * 0.20)",
      categories: scored.categories,
    },
    recommendations: scored.recommendations,
    robots,
    llms: {
      llmsTxt: {
        url: "https://example.com/llms.txt",
        httpStatus: 404,
        contentType: null,
        valid: false,
        soft404: false,
        lineCount: 0,
        linkCount: 0,
        h1: null,
        error: null,
      },
      llmsFullTxt: {
        url: "https://example.com/llms-full.txt",
        httpStatus: 404,
        contentType: null,
        valid: false,
        soft404: false,
        lineCount: 0,
        linkCount: 0,
        h1: null,
        error: null,
      },
    },
    page,
    pageType: html.pageType,
    html,
  };
}

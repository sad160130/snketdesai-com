import { AUDIT_DEADLINE_MS, AUDIT_USER_AGENT, SCORE_FORMULA } from "@/lib/ai-audit/constants";
import { fetchPublic } from "@/lib/ai-audit/fetch";
import {
  canonicalMatchesFinal,
  looksLikeHtmlDocument,
  parseDirectives,
  readPageMeta,
  analyzeHtml,
} from "@/lib/ai-audit/html";
import { analyzeLlms } from "@/lib/ai-audit/llms";
import { detectPageType } from "@/lib/ai-audit/page-type";
import { blankCrawlers, evaluateCrawlers, pathOf } from "@/lib/ai-audit/robots";
import { scoreAudit } from "@/lib/ai-audit/score";
import type { AuditReport, CrawlerCheck, PageReport } from "@/lib/ai-audit/types";

function splitBots(bots: CrawlerCheck[]) {
  return {
    searchBots: bots.filter((bot) => bot.category === "search"),
    trainingBots: bots.filter((bot) => bot.category === "training"),
  };
}

function pageNote(status: number | null, error: string | null, readable: boolean, htmlDocument: boolean): string | null {
  if (readable) return null;
  if (error && status === null) return error;
  if (status === 401 || status === 403 || status === 429) {
    return `The page HTML returned HTTP ${status}. robots.txt and llms.txt were still checked. A firewall or bot rule may be challenging automated fetches, so the content scores are not a grade of the article.`;
  }
  if (status === 404 || status === 410) return `The page returned HTTP ${status}.`;
  if (status !== null && status >= 500) return `The page returned HTTP ${status}.`;
  if (status !== null && status >= 300) return `The page returned HTTP ${status} and was not read as an article.`;
  if (status !== null && !htmlDocument) return "The response was not HTML, so citation signals were not scored from the body.";
  if (status !== null) return "The HTML response was empty, so citation signals were not scored.";
  return "The page fetch did not complete.";
}

export async function runAudit(url: URL, input: string): Promise<AuditReport> {
  const origin = `${url.protocol}//${url.host}`;
  const deadline = AbortSignal.timeout(AUDIT_DEADLINE_MS);
  const [robotsFetch, llmsFetch, llmsFullFetch, pageFetch] = await Promise.all([
    fetchPublic(new URL("/robots.txt", origin), "text/plain,*/*;q=0.1", deadline),
    fetchPublic(new URL("/llms.txt", origin), "text/plain,text/markdown,*/*;q=0.1", deadline),
    fetchPublic(new URL("/llms-full.txt", origin), "text/plain,text/markdown,*/*;q=0.1", deadline),
    fetchPublic(url, "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1", deadline),
  ]);

  const testedPath = pathOf(url).pathname;
  const robotsHtml = looksLikeHtmlDocument(robotsFetch.contentType, robotsFetch.body);
  let bots: CrawlerCheck[];
  let sitemaps: string[] = [];
  let found = false;
  let robotsError = robotsFetch.error;

  if (robotsFetch.status === 200 && !robotsFetch.error && !robotsHtml) {
    const evaluated = evaluateCrawlers(robotsFetch.body, url);
    bots = evaluated.bots;
    sitemaps = evaluated.sitemaps;
    found = true;
  } else if (robotsFetch.status === 404 || robotsFetch.status === 410) {
    bots = blankCrawlers("No robots.txt");
  } else if (robotsHtml && robotsFetch.status !== null && robotsFetch.status < 300) {
    bots = blankCrawlers("robots.txt returned HTML, not rules");
    robotsError = "robots.txt returned an HTML page, so it was not treated as rules.";
  } else {
    const why = robotsFetch.error ?? (robotsFetch.status ? `HTTP ${robotsFetch.status}` : "unavailable");
    bots = blankCrawlers(`robots.txt could not be fetched (${why})`);
    robotsError = robotsError ?? `robots.txt could not be fetched (${why}).`;
  }

  const grouped = splitBots(bots);
  const htmlDocument = looksLikeHtmlDocument(pageFetch.contentType, pageFetch.body);
  const readable = Boolean(
    pageFetch.status !== null &&
      pageFetch.status >= 200 &&
      pageFetch.status < 300 &&
      htmlDocument &&
      !pageFetch.error &&
      pageFetch.body.trim(),
  );
  const meta = readable
    ? readPageMeta(pageFetch.body)
    : {
        title: null,
        description: null,
        canonical: null,
        metaRobots: null,
        metaGooglebot: null,
        publishedTime: null,
        modifiedTime: null,
        ogType: null,
      };
  const xRobotsTag = pageFetch.headerText("x-robots-tag");
  const finalUrl = pageFetch.finalUrl;
  let note = pageNote(pageFetch.status, pageFetch.error, readable, htmlDocument);
  const html = readable ? analyzeHtml(pageFetch.body, finalUrl ?? url.href) : null;
  const pageType =
    html?.pageType ??
    detectPageType({
      url: finalUrl ?? url.href,
      ogType: null,
      jsonLdTypes: [],
      articlePresent: false,
      hasDateSignal: false,
    });
  if (readable && html?.likelyChallenge) {
    note = "The HTML looks like a bot challenge or access wall, not the article. Content scores describe that response, not a confirmed article.";
  }
  if (readable && pageFetch.truncated) {
    const cut = "The HTML was longer than 1.5 MB and was cut off. Scores use the first portion.";
    note = note ? `${note} ${cut}` : cut;
  }

  const page: PageReport = {
    requestedUrl: url.href,
    finalUrl,
    httpStatus: pageFetch.status,
    redirectCount: pageFetch.redirectCount,
    responseTimeMs: pageFetch.responseTimeMs,
    contentType: pageFetch.contentType,
    truncated: pageFetch.truncated,
    error: pageFetch.error,
    note,
    readable,
    xRobotsTag,
    metaRobots: meta.metaRobots,
    metaGooglebot: meta.metaGooglebot,
    directives: parseDirectives(xRobotsTag, meta.metaRobots, meta.metaGooglebot),
    canonical: meta.canonical,
    canonicalMatches: readable ? canonicalMatchesFinal(meta.canonical, finalUrl) : null,
    title: meta.title,
    description: meta.description ? meta.description.slice(0, 400) : null,
  };

  const robots = {
    url: robotsFetch.requestedUrl,
    httpStatus: robotsFetch.status,
    found,
    error: found ? null : robotsError,
    sitemaps,
    testedPath,
    searchBots: grouped.searchBots,
    trainingBots: grouped.trainingBots,
  };
  const llmsTxt = analyzeLlms(llmsFetch);
  const llmsFullTxt = analyzeLlms(llmsFullFetch);
  const scored = scoreAudit({
    normalizedUrl: url.href,
    robots,
    llmsTxt,
    llmsFullTxt,
    page,
    html,
  });

  return {
    ok: true,
    version: 1,
    input,
    normalizedUrl: url.href,
    fetchedAt: new Date().toISOString(),
    userAgent: AUDIT_USER_AGENT,
    scores: {
      overall: scored.overall,
      partial: scored.partial,
      partialReason: scored.partialReason,
      formula: SCORE_FORMULA,
      categories: scored.categories,
    },
    recommendations: scored.recommendations,
    robots,
    llms: { llmsTxt, llmsFullTxt },
    page,
    pageType,
    html,
  };
}

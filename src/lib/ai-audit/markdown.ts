import { AUDIT_AUTHOR } from "@/lib/ai-audit/constants";
import type { AuditReport, CrawlerCheck, Recommendation } from "@/lib/ai-audit/types";

function statusLabel(status: CrawlerCheck["status"]): string {
  if (status === "allowed") return "allowed";
  if (status === "blocked") return "blocked";
  if (status === "restricted") return "restricted";
  return "not specified";
}

function sourceLabel(source: CrawlerCheck["source"]): string {
  if (source === "explicit") return "explicit group";
  if (source === "wildcard") return "wildcard *";
  return "no group";
}

function priorityLabel(priority: Recommendation["priority"]): string {
  if (priority === "high") return "High";
  if (priority === "medium") return "Medium";
  return "Quick win";
}

function botLines(bots: CrawlerCheck[]): string[] {
  return bots.map(
    (bot) =>
      `- ${bot.token} (${bot.label}): ${statusLabel(bot.status)}. ${bot.matchedRule}. Source: ${sourceLabel(bot.source)}.`,
  );
}

function yn(value: boolean): string {
  return value ? "yes" : "no";
}

export function auditToMarkdown(
  report: AuditReport,
  meta: { columnTitle: string; columnHref: string; toolUrl: string },
): string {
  const lines: string[] = [
    "# AI Citability Audit",
    "",
    `URL: ${report.normalizedUrl}`,
    `Audited: ${report.fetchedAt}`,
    `Detected page type: ${report.pageType.label}. ${report.pageType.reason}`,
    `Overall AI Citability Readiness Score: ${report.scores.overall}/100${report.scores.partial ? " (incomplete)" : ""}`,
    "",
  ];

  if (report.scores.partial && report.scores.partialReason) {
    lines.push(`Note: ${report.scores.partialReason}`, "");
  }

  lines.push(
    `Prepared for review with the AI Crawler & Citability Checker.`,
    `Author: ${AUDIT_AUTHOR}`,
    `Tool: ${meta.toolUrl}`,
    "",
    "## Scores",
    "",
    report.scores.formula,
    "",
  );

  for (const category of report.scores.categories) {
    const measured = category.measured ? `${category.score}/100` : `${category.score}/100, not fully measured`;
    lines.push(`- ${category.label} (weight ${Math.round(category.weight * 100)}%): ${measured}. ${category.summary}`);
  }

  lines.push("", "## Prioritized fixes", "");
  report.recommendations.forEach((item, index) => {
    lines.push(`${index + 1}. **${priorityLabel(item.priority)}.** ${item.title}. ${item.detail}`);
  });

  lines.push(
    "",
    "## AI search and retrieval bots",
    "",
    "Blocking these hurts live citations. They fetch a page when an answer is generated.",
    "",
    ...botLines(report.robots.searchBots),
    "",
    "## AI training bots",
    "",
    "These bots collect pages for training or bulk use. Blocking them is a separate choice from live citations.",
    "",
    ...botLines(report.robots.trainingBots),
    "",
    `robots.txt: ${report.robots.url}`,
    `HTTP status: ${report.robots.httpStatus ?? "not fetched"}`,
    `Tested path: ${report.robots.testedPath}`,
    "",
    "## Fetched vs cited signals",
    "",
    `- HTTP status: ${report.page.httpStatus ?? "not fetched"}`,
    `- Final URL: ${report.page.finalUrl ?? "unknown"}`,
    `- Redirects: ${report.page.redirectCount}`,
    `- Response time: ${report.page.responseTimeMs === null ? "unknown" : `${report.page.responseTimeMs} ms`}`,
    `- X-Robots-Tag: ${report.page.xRobotsTag ?? "none"}`,
    `- Meta robots: ${report.page.metaRobots ?? "none"}`,
    `- Meta googlebot: ${report.page.metaGooglebot ?? "none"}`,
    `- Canonical: ${report.page.canonical ?? "none"}${report.page.canonicalMatches === true ? " (matches final URL)" : report.page.canonicalMatches === false ? " (does not match final URL)" : ""}`,
    `- Title: ${report.page.title ?? "none"}`,
    `- Meta description: ${report.page.description ?? "none"}`,
  );

  if (report.html) {
    const html = report.html;
    lines.push(
      `- Visible words: ${html.wordCount}`,
      `- JavaScript shell: ${yn(html.likelyJsShell)}`,
      `- H1 count: ${html.h1Count}${html.h1Texts[0] ? `. First H1: ${html.h1Texts[0]}` : ""}`,
      `- H2 count: ${html.h2Count}`,
      `- H3 count: ${html.h3Count}`,
      `- main: ${yn(html.mainPresent)}. article: ${yn(html.articlePresent)}`,
      `- Detected page type: ${html.pageType.label}`,
      `- Open Graph og:type: ${html.ogType ?? "none"}`,
      `- JSON-LD types: ${html.jsonLdTypes.length ? html.jsonLdTypes.join(", ") : "none"}`,
      `- JSON-LD author: ${yn(html.author)}. publisher: ${yn(html.publisher)}. sameAs: ${yn(html.sameAs)}`,
      `- JSON-LD datePublished: ${yn(html.datePublished)}. dateModified: ${yn(html.dateModified)}`,
      `- Lists: ${html.listCount}. Tables: ${html.tableCount}`,
      `- Outbound domains: ${html.externalDomainCount}${html.externalDomains.length ? ` (${html.externalDomains.join(", ")})` : ""}`,
      `- Paragraphs: ${html.paragraphCount}. Concise paragraphs (20 to 80 words): ${html.conciseParagraphCount}`,
      `- time element: ${yn(html.hasTimeElement)}`,
      `- article:published_time: ${html.publishedTime ?? "none"}`,
      `- article:modified_time: ${html.modifiedTime ?? "none"}`,
    );
  } else {
    lines.push("- Page HTML: not measured");
  }

  const llms = report.llms.llmsTxt;
  const full = report.llms.llmsFullTxt;
  lines.push(
    `- llms.txt: ${llms.valid ? `valid, HTTP ${llms.httpStatus}, ${llms.lineCount} lines, ${llms.linkCount} links` : llms.soft404 ? `HTML response, HTTP ${llms.httpStatus}` : `not found (${llms.httpStatus ?? "no response"})`}${llms.h1 ? `. H1: ${llms.h1}` : ""}`,
    `- llms-full.txt: ${full.valid ? `valid, HTTP ${full.httpStatus}, ${full.lineCount} lines` : full.soft404 ? `HTML response, HTTP ${full.httpStatus}` : `not found (${full.httpStatus ?? "no response"})`}`,
    "",
    "## Why this matters",
    "",
    "A crawler can fetch a URL and still have nothing clean to cite. Access and extractability are different checks.",
    `${meta.columnTitle}: ${meta.columnHref}`,
    "",
    AUDIT_AUTHOR,
  );

  return lines.join("\n");
}

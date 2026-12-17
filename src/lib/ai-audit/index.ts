/**
 * Public entry for the audit engine.
 * The single-URL route and the competitor route both import this module,
 * so they share one SSRF check, fetcher, robots.txt analyzer, llms.txt check,
 * HTML extract, schema read, and citability score.
 */

export { runAudit } from "@/lib/ai-audit/run";
export { runExtraction } from "@/lib/ai-audit/extract-run";
export { buildComparison, comparisonToMarkdown } from "@/lib/ai-audit/compare";
export { pageIdentity, sameAuditPage } from "@/lib/ai-audit/identity";
export { AuditInputError, assertPublicUrl, normalizeAuditUrl } from "@/lib/ai-audit/ssrf";
export type {
  CategoryDelta,
  ComparisonReport,
  CompareWinner,
  CrawlerDiff,
  GapImpact,
  PriorityGap,
} from "@/lib/ai-audit/compare";

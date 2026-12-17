/** Public identity for outbound audit fetches. Never impersonate a search crawler. */
export const AUDIT_USER_AGENT =
  "SnketDesaiAIAudit/1.0 (+https://www.snketdesai.com/ai-search-measurement-kit)";

export const PER_FETCH_TIMEOUT_MS = 7_000;
export const MAX_BODY_BYTES = 1_572_864;
export const AUDIT_DEADLINE_MS = 12_000;
export const MAX_REDIRECTS = 3;

export const SCORE_FORMULA =
  "overall = round(crawl * 0.30 + extractability * 0.30 + entity * 0.20 + citability * 0.20)";

export const AUDIT_AUTHOR = "Snket Desai, Director of SEO, Spot Easy";

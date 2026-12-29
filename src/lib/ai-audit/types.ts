export type CrawlerCategory = "search" | "training";

export type CrawlerStatus = "allowed" | "blocked" | "restricted" | "not_specified";

export type RuleSource = "explicit" | "wildcard" | "none";

export type CrawlerCheck = {
  token: string;
  label: string;
  category: CrawlerCategory;
  status: CrawlerStatus;
  matchedRule: string;
  source: RuleSource;
};

export type RobotsReport = {
  url: string;
  httpStatus: number | null;
  found: boolean;
  error: string | null;
  sitemaps: string[];
  testedPath: string;
  searchBots: CrawlerCheck[];
  trainingBots: CrawlerCheck[];
};

export type LlmsFileReport = {
  url: string;
  httpStatus: number | null;
  contentType: string | null;
  valid: boolean;
  soft404: boolean;
  lineCount: number;
  linkCount: number;
  h1: string | null;
  error: string | null;
};

export type DirectiveReport = {
  noindex: boolean;
  nosnippet: boolean;
  noai: boolean;
  noimageai: boolean;
  maxSnippet: string | null;
};

export type PageReport = {
  requestedUrl: string;
  finalUrl: string | null;
  httpStatus: number | null;
  redirectCount: number;
  responseTimeMs: number | null;
  contentType: string | null;
  truncated: boolean;
  error: string | null;
  note: string | null;
  readable: boolean;
  xRobotsTag: string | null;
  metaRobots: string | null;
  metaGooglebot: string | null;
  directives: DirectiveReport;
  canonical: string | null;
  canonicalMatches: boolean | null;
  title: string | null;
  description: string | null;
};

export type PageTypeId =
  | "homepage"
  | "article"
  | "product"
  | "local_business"
  | "reference"
  | "scripture"
  | "other";

export type PageTypeReport = {
  id: PageTypeId;
  label: string;
  reason: string;
};

export type HtmlReport = {
  wordCount: number;
  mainPresent: boolean;
  articlePresent: boolean;
  h1Count: number;
  h1Texts: string[];
  h2Count: number;
  h3Count: number;
  likelyJsShell: boolean;
  likelyChallenge: boolean;
  scriptCount: number;
  ogType: string | null;
  pageType: PageTypeReport;
  jsonLdTypes: string[];
  jsonLdBlocks: number;
  jsonLdParseErrors: number;
  author: boolean;
  datePublished: boolean;
  dateModified: boolean;
  publisher: boolean;
  sameAs: boolean;
  listCount: number;
  tableCount: number;
  externalDomains: string[];
  externalDomainCount: number;
  hasTimeElement: boolean;
  publishedTime: string | null;
  modifiedTime: string | null;
  paragraphCount: number;
  conciseParagraphCount: number;
  /** Count of numeric tokens in the visible HTML, such as 42, 1,420, or 12%. */
  numberCount: number;
};

export type ScoreBreakdown = {
  label: string;
  points: number;
  max: number;
  detail: string;
};

export type ScoreCategoryId = "crawl" | "extractability" | "entity" | "citability";

export type ScoreCategory = {
  id: ScoreCategoryId;
  label: string;
  score: number;
  weight: number;
  measured: boolean;
  summary: string;
  breakdown: ScoreBreakdown[];
};

export type RecommendationPriority = "high" | "medium" | "quick_win";

export type Recommendation = {
  priority: RecommendationPriority;
  title: string;
  detail: string;
};

export type AuditReport = {
  ok: true;
  version: 1;
  input: string;
  normalizedUrl: string;
  fetchedAt: string;
  userAgent: string;
  scores: {
    overall: number;
    partial: boolean;
    partialReason: string | null;
    formula: string;
    categories: ScoreCategory[];
  };
  recommendations: Recommendation[];
  robots: RobotsReport;
  llms: {
    llmsTxt: LlmsFileReport;
    llmsFullTxt: LlmsFileReport;
  };
  page: PageReport;
  pageType: PageTypeReport;
  html: HtmlReport | null;
};

export type AuditFailure = {
  ok: false;
  error: string;
};

export type AuditResponse = AuditReport | AuditFailure;

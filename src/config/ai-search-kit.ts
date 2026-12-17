/**
 * Public copy for the AI crawler tools.
 * The original kit route stays /ai-search-measurement-kit so existing links keep working.
 */

export const kitPath = "/ai-search-measurement-kit";
export const diffPath = "/ai-competitor-diff";
export const extractPath = "/ai-passage-extractor";

/** www host, matching the canonical published for each tool. */
export const kitCanonical = "https://www.snketdesai.com/ai-search-measurement-kit";
export const diffCanonical = "https://www.snketdesai.com/ai-competitor-diff";
export const extractCanonical = "https://www.snketdesai.com/ai-passage-extractor";

export const kitTitle = "AI Crawler & Citability Checker";
export const diffTitle = "Competitor AI Citability Diff";
export const extractTitle = "AI Bot View & Passage Grader";

export const kitDescription =
  "Free AI search suite: check crawler access, compare a competitor, and see the exact text an AI bot can cite. No login.";

export const diffDescription =
  "Free side-by-side comparison of your URL and a competitor on AI crawler access, server-rendered HTML, schema, and citability.";

export const extractDescription =
  "Free view of the non-JavaScript text an AI bot fetches, with a section-by-section citability grade and rewrite notes.";

/** MediaPost Column #2. The tools link here for the fetch-versus-cite argument. */
export const mediaPostColumn = {
  title: "Why What\u2019s \u2018Fetched\u2019 Isn\u2019t Always Cited In AI Search",
  publication: "MediaPost Marketing Insider",
  date: "December 14, 2026",
  href: "https://www.mediapost.com/publications/article/420087/why-whats-fetched-isnt-always-cited-in-ai-sear.html",
} as const;

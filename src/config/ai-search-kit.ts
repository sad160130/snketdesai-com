/**
 * Public copy for the AI crawler tools.
 * The original kit route stays /ai-search-measurement-kit so existing links keep working.
 */

export const kitPath = "/ai-search-measurement-kit";
export const diffPath = "/ai-competitor-diff";

/** www host, matching the canonical published for each tool. */
export const kitCanonical = "https://www.snketdesai.com/ai-search-measurement-kit";
export const diffCanonical = "https://www.snketdesai.com/ai-competitor-diff";

export const kitTitle = "AI Crawler & Citability Checker";
export const diffTitle = "Competitor AI Citability Diff";

export const kitDescription =
  "Free live check of whether AI search bots can fetch a URL, and whether the HTML is worth citing. Audit one page, or compare it with a competitor.";

export const diffDescription =
  "Free side-by-side comparison of your URL and a competitor on AI crawler access, server-rendered HTML, schema, and citability.";

/** MediaPost Column #2. Both tools link here for the fetch-versus-cite argument. */
export const mediaPostColumn = {
  title: "Why What\u2019s \u2018Fetched\u2019 Isn\u2019t Always Cited In AI Search",
  publication: "MediaPost Marketing Insider",
  date: "December 14, 2026",
  href: "https://www.mediapost.com/publications/article/420087/why-whats-fetched-isnt-always-cited-in-ai-sear.html",
} as const;

/**
 * Public copy for the AI Crawler & Citability Checker.
 * The route stays /ai-search-measurement-kit so existing links keep working.
 */

export const kitPath = "/ai-search-measurement-kit";

/** www host, matching the canonical published for this page. */
export const kitCanonical =
  "https://www.snketdesai.com/ai-search-measurement-kit";

export const kitTitle = "AI Crawler & Citability Checker";

export const kitDescription =
  "Free live check of whether AI search bots can fetch a URL, and whether the HTML is worth citing. See crawler access, server-rendered text, schema, and a citability score.";

/** MediaPost Column #2. The checker links here for the fetch-versus-cite argument. */
export const mediaPostColumn = {
  title: "Why What\u2019s \u2018Fetched\u2019 Isn\u2019t Always Cited In AI Search",
  publication: "MediaPost Marketing Insider",
  date: "December 14, 2026",
  href: "https://www.mediapost.com/publications/article/420087/why-whats-fetched-isnt-always-cited-in-ai-sear.html",
} as const;

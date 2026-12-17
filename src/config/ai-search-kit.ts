/**
 * Public copy and constants for the AI Search Measurement Kit.
 * Patterns are the GA4 source regexes, kept here so the page and the
 * copy buttons cannot drift apart.
 */

export const kitPath = "/ai-search-measurement-kit";

/** www host, matching the canonical published for this page. */
export const kitCanonical =
  "https://www.snketdesai.com/ai-search-measurement-kit";

export const kitTitle = "AI Search Measurement Kit";

export const kitDescription =
  "Free kit for measuring AI assistant referrals in GA4 and reporting them each week beside search, with setup steps, regex patterns, and scorecard templates.";

/** Channel condition for "AI referrals (named sources)". Full source match. */
export const combinedPattern = String.raw`^(.*\.)?(chatgpt\.com|perplexity\.ai|claude\.ai|copilot\.com)$|^(chat\.openai\.com|gemini\.google\.com|bard\.google\.com|copilot\.microsoft\.com)$`;

/**
 * Example from Google's Custom channel groups help page.
 * Published only for comparison. The kit uses combinedPattern instead.
 */
export const googleExamplePattern = String.raw`^.*ai|.*\.openai.*|.*chatgpt.*|.*gemini.*|.*gpt.*|.*copilot.*|.*perplexity.*|.*google.*bard.*|.*bard.*google.*|.*bard.*|.*.*gemini.*google.*$`;

export const sourcePatterns = [
  {
    assistant: "ChatGPT",
    sources: "chatgpt.com, chat.openai.com",
    pattern: String.raw`(.*\.)?chatgpt\.com|chat\.openai\.com`,
  },
  {
    assistant: "Perplexity",
    sources: "perplexity.ai, www.perplexity.ai",
    pattern: String.raw`(.*\.)?perplexity\.ai`,
  },
  {
    assistant: "Gemini",
    sources: "gemini.google.com, bard.google.com (older)",
    pattern: String.raw`gemini\.google\.com|bard\.google\.com`,
  },
  {
    assistant: "Microsoft Copilot",
    sources: "copilot.microsoft.com, copilot.com",
    pattern: String.raw`copilot\.microsoft\.com|(.*\.)?copilot\.com`,
  },
  {
    assistant: "Claude",
    sources: "claude.ai",
    pattern: String.raw`(.*\.)?claude\.ai`,
  },
] as const;

export const perAssistantPatterns = [
  {
    channel: "ChatGPT",
    pattern: String.raw`^(.*\.)?chatgpt\.com$|^chat\.openai\.com$`,
  },
  {
    channel: "Perplexity",
    pattern: String.raw`^(.*\.)?perplexity\.ai$`,
  },
  {
    channel: "Gemini",
    pattern: String.raw`^gemini\.google\.com$|^bard\.google\.com$`,
  },
  {
    channel: "Copilot",
    pattern: String.raw`^copilot\.microsoft\.com$|^(.*\.)?copilot\.com$`,
  },
  {
    channel: "Claude",
    pattern: String.raw`^(.*\.)?claude\.ai$`,
  },
] as const;

export const scorecardFiles = [
  {
    href: `${kitPath}/weekly-seo-scorecard-template.csv`,
    filename: "weekly-seo-scorecard-template.csv",
    title: "Long format",
    detail:
      "One row per metric, ready for Google Sheets or Excel. Week dates and values are blank for you to fill in.",
  },
  {
    href: `${kitPath}/weekly-seo-scorecard-wide-template.csv`,
    filename: "weekly-seo-scorecard-wide-template.csv",
    title: "Wide format",
    detail:
      "One row per week and one column per metric, for trend charts. The file ships with the header row.",
  },
] as const;

export const shouldMatch = [
  "chatgpt.com",
  "www.chatgpt.com",
  "chat.openai.com",
  "perplexity.ai",
  "www.perplexity.ai",
  "gemini.google.com",
  "bard.google.com",
  "copilot.microsoft.com",
  "claude.ai",
] as const;

export const shouldNotMatch = [
  "google",
  "bing",
  "openai.com",
  "email",
  "(direct)",
] as const;

export const mediaPostColumns = [
  {
    title: "The Referral Your Dashboard Calls \u2018Other\u2019",
    publication: "MediaPost Marketing Insider",
    date: "December 1, 2026",
    href: "https://www.mediapost.com/publications/article/419782/the-referral-your-dashboard-calls-other.html",
  },
  {
    title: "Why What\u2019s \u2018Fetched\u2019 Isn\u2019t Always Cited In AI Search",
    publication: "MediaPost Marketing Insider",
    date: "December 14, 2026",
    href: "https://www.mediapost.com/publications/article/420087/why-whats-fetched-isnt-always-cited-in-ai-sear.html",
  },
] as const;

export const ga4HelpLinks = [
  {
    label: "Default channel group",
    href: "https://support.google.com/analytics/answer/9756891",
  },
  {
    label: "Custom channel groups",
    href: "https://support.google.com/analytics/answer/13051316",
  },
  {
    label: "About regular expressions",
    href: "https://support.google.com/analytics/answer/1034324",
  },
  {
    label: "Get started with Explorations",
    href: "https://support.google.com/analytics/answer/7579450",
  },
] as const;

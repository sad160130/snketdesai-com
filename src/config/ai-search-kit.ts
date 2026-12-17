/**
 * Public copy for the AI crawler tools.
 * The original kit route stays /ai-search-measurement-kit so existing links keep working.
 */

export const kitPath = "/ai-search-measurement-kit";
// /ai-competitor-diff and /ai-passage-extractor redirect here and forward url and competitor query params.

export type ToolMode = "audit" | "compare" | "extract";

type SearchValue = string | string[] | undefined;

export function firstQuery(value: SearchValue): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const trimmed = item.trim();
      if (trimmed) return trimmed;
    }
  }
  return null;
}

export function toolModeFromQuery(params: Record<string, SearchValue>): ToolMode {
  const requested = firstQuery(params.mode);
  if (requested === "audit" || requested === "compare" || requested === "extract") return requested;
  if (firstQuery(params.competitor) || firstQuery(params.competitorUrl)) return "compare";
  return "audit";
}

export function kitHref(
  mode: ToolMode,
  params: { url?: string | null; competitor?: string | null } = {},
): string {
  const next = new URLSearchParams();
  if (mode !== "audit") next.set("mode", mode);
  if (params.url) next.set("url", params.url);
  if (params.competitor) next.set("competitor", params.competitor);
  const query = next.toString();
  return query ? `${kitPath}?${query}` : kitPath;
}

/** www host, matching the canonical published for the hub. */
export const kitCanonical = "https://www.snketdesai.com/ai-search-measurement-kit";

export const kitTitle = "AI Crawler & Citability Checker";

export const kitDescription =
  "Free AI search suite: check crawler access, compare a competitor, and see the exact text an AI bot can cite. No login.";

/** MediaPost Column #2. The tools link here for the fetch-versus-cite argument. */
export const mediaPostColumn = {
  title: "Why What\u2019s \u2018Fetched\u2019 Isn\u2019t Always Cited In AI Search",
  publication: "MediaPost Marketing Insider",
  date: "December 14, 2026",
  href: "https://www.mediapost.com/publications/article/420087/why-whats-fetched-isnt-always-cited-in-ai-sear.html",
} as const;

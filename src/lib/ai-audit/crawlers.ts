import type { CrawlerCategory } from "@/lib/ai-audit/types";

export type CrawlerDef = {
  token: string;
  label: string;
  category: CrawlerCategory;
};

/**
 * Product tokens checked against robots.txt.
 * Search bots fetch pages for live answers. Training bots are a separate choice.
 */
export const CRAWLERS: readonly CrawlerDef[] = [
  { token: "OAI-SearchBot", label: "OpenAI Search", category: "search" },
  { token: "ChatGPT-User", label: "ChatGPT live browsing", category: "search" },
  { token: "PerplexityBot", label: "Perplexity Search", category: "search" },
  { token: "Perplexity-User", label: "Perplexity live browsing", category: "search" },
  { token: "Claude-SearchBot", label: "Anthropic live retrieval", category: "search" },
  { token: "Claude-User", label: "Anthropic live retrieval", category: "search" },
  { token: "GPTBot", label: "OpenAI Training", category: "training" },
  { token: "ClaudeBot", label: "Anthropic Training", category: "training" },
  { token: "Google-Extended", label: "Gemini / Vertex AI", category: "training" },
  { token: "Applebot-Extended", label: "Apple Intelligence", category: "training" },
  { token: "Meta-ExternalAgent", label: "Meta AI", category: "training" },
  { token: "Bytespider", label: "ByteDance", category: "training" },
  { token: "CCBot", label: "Common Crawl", category: "training" },
];

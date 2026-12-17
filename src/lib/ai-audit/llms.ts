import type { PublicFetch } from "@/lib/ai-audit/fetch";
import { looksLikeHtmlDocument } from "@/lib/ai-audit/html";
import type { LlmsFileReport } from "@/lib/ai-audit/types";

export function analyzeLlms(result: PublicFetch): LlmsFileReport {
  const report: LlmsFileReport = {
    url: result.requestedUrl,
    httpStatus: result.status,
    contentType: result.contentType,
    valid: false,
    soft404: false,
    lineCount: 0,
    linkCount: 0,
    h1: null,
    error: result.error,
  };

  if (result.status === null) return report;
  if (result.status === 404 || result.status === 410) return report;

  const html = looksLikeHtmlDocument(result.contentType, result.body);
  if (result.status >= 200 && result.status < 300 && html) {
    return { ...report, soft404: true, error: "The URL returned HTML, so it was not counted as llms.txt." };
  }

  if (result.status < 200 || result.status >= 300 || !result.body.trim() || result.error) {
    return report;
  }

  const text = result.body.replace(/^\uFEFF/, "");
  const links = new Set<string>();
  for (const match of text.matchAll(/\[[^\]]+\]\((https?:\/\/[^)\s]+)\)/gi)) {
    if (match[1]) links.add(match[1]);
  }
  for (const match of text.matchAll(/https?:\/\/[^\s)<]+/gi)) {
    if (match[0]) links.add(match[0]);
  }
  const heading = text.match(/^#\s+(\S.*)$/m);

  return {
    ...report,
    valid: true,
    lineCount: text.split(/\r?\n/).length,
    linkCount: links.size,
    h1: heading?.[1]?.trim().slice(0, 180) ?? null,
    error: null,
  };
}

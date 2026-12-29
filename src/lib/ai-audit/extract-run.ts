import { AUDIT_DEADLINE_MS } from "@/lib/ai-audit/constants";
import { buildExtractionFromHtml, type ExtractionOptions, type ExtractionReport } from "@/lib/ai-audit/extract";
import { fetchPublic } from "@/lib/ai-audit/fetch";
import { looksLikeHtmlDocument } from "@/lib/ai-audit/html";

export class ExtractionFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExtractionFetchError";
  }
}

export async function runExtraction(url: URL, input: string, options: ExtractionOptions = {}): Promise<ExtractionReport> {
  const deadline = AbortSignal.timeout(AUDIT_DEADLINE_MS);
  const page = await fetchPublic(url, "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1", deadline);
  if (page.error && page.status === null) {
    throw new ExtractionFetchError(page.error);
  }
  if (page.status !== null && page.status >= 400 && !page.body.trim()) {
    throw new ExtractionFetchError(`The page returned HTTP ${page.status} without HTML.`);
  }
  if (!looksLikeHtmlDocument(page.contentType, page.body)) {
    throw new ExtractionFetchError("That URL did not return HTML.");
  }
  const built = buildExtractionFromHtml(page.body, page.finalUrl ?? url.href, page.truncated, options);
  return {
    ok: true,
    input,
    normalizedUrl: url.href,
    finalUrl: page.finalUrl,
    httpStatus: page.status,
    fetchedAt: new Date().toISOString(),
    ...built,
  };
}

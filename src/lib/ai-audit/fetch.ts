import { AUDIT_USER_AGENT, MAX_BODY_BYTES, MAX_REDIRECTS, PER_FETCH_TIMEOUT_MS } from "@/lib/ai-audit/constants";
import { AuditInputError, assertPublicUrl } from "@/lib/ai-audit/ssrf";

export type PublicFetch = {
  requestedUrl: string;
  finalUrl: string | null;
  status: number | null;
  redirectCount: number;
  responseTimeMs: number | null;
  contentType: string | null;
  headerText: (name: string) => string | null;
  body: string;
  truncated: boolean;
  error: string | null;
};

function abortMessage(deadline: AbortSignal): string {
  if (deadline.aborted) return "The audit ran out of time before this check finished.";
  return "The request timed out after 7 seconds.";
}

async function readCapped(response: Response, maxBytes: number): Promise<{ text: string; truncated: boolean }> {
  const reader = response.body?.getReader();
  if (!reader) {
    const text = await response.text();
    if (text.length <= maxBytes) return { text, truncated: false };
    return { text: text.slice(0, maxBytes), truncated: true };
  }

  const chunks: Uint8Array[] = [];
  let received = 0;
  let truncated = false;
  while (received < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    if (received + value.byteLength > maxBytes) {
      chunks.push(value.subarray(0, maxBytes - received));
      received = maxBytes;
      truncated = true;
      break;
    }
    chunks.push(value);
    received += value.byteLength;
  }
  await reader.cancel().catch(() => undefined);
  const buffer = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
  return { text: buffer.toString("utf8"), truncated };
}

export async function fetchPublic(
  target: URL,
  accept: string,
  deadline: AbortSignal,
): Promise<PublicFetch> {
  const started = Date.now();
  let current = target;
  let redirects = 0;

  const fail = (error: string, status: number | null, finalUrl: string | null): PublicFetch => ({
    requestedUrl: target.href,
    finalUrl,
    status,
    redirectCount: redirects,
    responseTimeMs: Date.now() - started,
    contentType: null,
    headerText: () => null,
    body: "",
    truncated: false,
    error,
  });

  try {
    while (true) {
      await assertPublicUrl(current);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), PER_FETCH_TIMEOUT_MS);
      const onDeadline = () => controller.abort();
      if (deadline.aborted) controller.abort();
      else deadline.addEventListener("abort", onDeadline, { once: true });

      let response: Response;
      try {
        response = await fetch(current, {
          method: "GET",
          redirect: "manual",
          signal: controller.signal,
          cache: "no-store",
          headers: {
            "User-Agent": AUDIT_USER_AGENT,
            Accept: accept,
            "Accept-Language": "en",
          },
        });
      } finally {
        clearTimeout(timer);
        deadline.removeEventListener("abort", onDeadline);
      }

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        await response.body?.cancel().catch(() => undefined);
        if (!location) {
          return fail("Redirect with no Location header.", response.status, current.href);
        }
        if (redirects >= MAX_REDIRECTS) {
          return fail("Too many redirects.", response.status, current.href);
        }
        let next: URL;
        try {
          next = new URL(location, current);
        } catch {
          return fail("Redirect Location was not a valid URL.", response.status, current.href);
        }
        redirects += 1;
        current = next;
        continue;
      }

      const { text, truncated } = await readCapped(response, MAX_BODY_BYTES);
      const headers = response.headers;
      return {
        requestedUrl: target.href,
        finalUrl: current.href,
        status: response.status,
        redirectCount: redirects,
        responseTimeMs: Date.now() - started,
        contentType: headers.get("content-type"),
        headerText: (name) => headers.get(name),
        body: text,
        truncated,
        error: null,
      };
    }
  } catch (error) {
    if (error instanceof AuditInputError) {
      return fail(error.message, null, current.href);
    }
    if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) {
      return fail(abortMessage(deadline), null, null);
    }
    return fail("The request failed before a response arrived.", null, null);
  }
}

import { NextResponse } from "next/server";
import { AuditInputError, assertPublicUrl, normalizeAuditUrl } from "@/lib/ai-audit";
import { ExtractionFetchError, runExtraction } from "@/lib/ai-audit/extract-run";

export const runtime = "nodejs";
export const maxDuration = 15;
export const dynamic = "force-dynamic";

function jsonError(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });
}

async function handle(raw: string | null, query: string | null, citationAnswer: string | null) {
  if (!raw || !raw.trim()) return jsonError("Enter a URL to grade.", 400);
  try {
    const url = normalizeAuditUrl(raw);
    await assertPublicUrl(url);
    const report = await runExtraction(url, raw.trim(), {
      query: query?.trim() || null,
      citationAnswer: citationAnswer?.trim() || null,
    });
    return NextResponse.json(report, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuditInputError || error instanceof ExtractionFetchError) {
      return jsonError(error.message, 400);
    }
    console.error("ai-extract failed");
    return jsonError("The extraction could not be completed. Try again in a moment.", 500);
  }
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  return handle(params.get("url"), params.get("q") ?? params.get("query"), params.get("answer"));
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    const params = new URL(request.url).searchParams;
    return handle(params.get("url"), params.get("q") ?? params.get("query"), params.get("answer"));
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Send a JSON body with a url field.", 400);
  }
  const record = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
  const url = record && typeof record.url === "string" ? record.url : null;
  const query = record && typeof record.query === "string" ? record.query : record && typeof record.q === "string" ? record.q : null;
  const citationAnswer = record && typeof record.citationAnswer === "string" ? record.citationAnswer : null;
  return handle(url, query, citationAnswer);
}

import { NextResponse } from "next/server";
import { AuditInputError, assertPublicUrl, normalizeAuditUrl } from "@/lib/ai-audit";
import { ExtractionFetchError, runExtraction } from "@/lib/ai-audit/extract-run";

export const runtime = "nodejs";
export const maxDuration = 15;
export const dynamic = "force-dynamic";

function jsonError(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });
}

async function handle(raw: string | null) {
  if (!raw || !raw.trim()) return jsonError("Enter a URL to grade.", 400);
  try {
    const url = normalizeAuditUrl(raw);
    await assertPublicUrl(url);
    const report = await runExtraction(url, raw.trim());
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
  return handle(new URL(request.url).searchParams.get("url"));
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return handle(new URL(request.url).searchParams.get("url"));
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Send a JSON body with a url field.", 400);
  }
  const url =
    typeof body === "object" && body !== null && "url" in body && typeof body.url === "string" ? body.url : null;
  return handle(url);
}

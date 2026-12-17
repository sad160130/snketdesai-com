import { NextResponse } from "next/server";
import {
  AuditInputError,
  assertPublicUrl,
  buildComparison,
  normalizeAuditUrl,
  runAudit,
  sameAuditPage,
} from "@/lib/ai-audit";

export const runtime = "nodejs";
export const maxDuration = 20;
export const dynamic = "force-dynamic";

const SAME_PAGE = "Those two URLs are the same page. Enter a competitor URL that is different from yours.";

function jsonError(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });
}

function readField(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function parse(label: "Your URL" | "Competitor URL", raw: string | null): { url: URL; input: string } {
  if (!raw || !raw.trim()) {
    throw new AuditInputError(label === "Your URL" ? "Enter your URL." : "Enter a competitor URL.");
  }
  try {
    return { url: normalizeAuditUrl(raw), input: raw.trim() };
  } catch (error) {
    if (error instanceof AuditInputError) {
      throw new AuditInputError(`${label}: ${error.message}`);
    }
    throw error;
  }
}

async function guardPublic(label: "Your URL" | "Competitor URL", url: URL) {
  try {
    await assertPublicUrl(url);
  } catch (error) {
    if (error instanceof AuditInputError) {
      throw new AuditInputError(`${label}: ${error.message}`);
    }
    throw error;
  }
}

async function handle(rawUrl: string | null, rawCompetitor: string | null) {
  try {
    const yours = parse("Your URL", rawUrl);
    const competitor = parse("Competitor URL", rawCompetitor);
    if (sameAuditPage(yours.url, competitor.url)) return jsonError(SAME_PAGE, 400);
    await Promise.all([guardPublic("Your URL", yours.url), guardPublic("Competitor URL", competitor.url)]);
    const [yourAudit, competitorAudit] = await Promise.all([
      runAudit(yours.url, yours.input),
      runAudit(competitor.url, competitor.input),
    ]);
    return NextResponse.json(buildComparison(yourAudit, competitorAudit), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof AuditInputError) return jsonError(error.message, 400);
    console.error("ai-compare failed");
    return jsonError("The comparison could not be completed. Try again in a moment.", 500);
  }
}

function fromSearch(request: Request): { url: string | null; competitor: string | null } {
  const params = new URL(request.url).searchParams;
  return {
    url: params.get("url"),
    competitor: params.get("competitor") ?? params.get("competitorUrl"),
  };
}

export async function GET(request: Request) {
  const query = fromSearch(request);
  return handle(query.url, query.competitor);
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    const query = fromSearch(request);
    return handle(query.url, query.competitor);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Send a JSON body with url and competitorUrl.", 400);
  }

  if (typeof body !== "object" || body === null) {
    return jsonError("Send a JSON body with url and competitorUrl.", 400);
  }

  const record = body as Record<string, unknown>;
  const url = readField(record.url);
  const competitor = readField(record.competitorUrl) ?? readField(record.competitor);
  return handle(url, competitor);
}

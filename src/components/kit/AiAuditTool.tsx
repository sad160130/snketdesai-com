"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { auditToMarkdown } from "@/lib/ai-audit/markdown";
import type {
  AuditReport,
  AuditResponse,
  CrawlerCheck,
  CrawlerStatus,
  Recommendation,
  ScoreCategory,
} from "@/lib/ai-audit/types";

const EXAMPLES = [
  { label: "snketdesai.com", url: "https://www.snketdesai.com" },
  { label: "spoteasy.com", url: "https://spoteasy.com" },
  { label: "moz.com/blog", url: "https://moz.com/blog" },
] as const;

let activeRequest = 0;

function statusLabel(status: CrawlerStatus): string {
  if (status === "allowed") return "Allowed";
  if (status === "blocked") return "Blocked";
  if (status === "restricted") return "Restricted";
  return "Not specified";
}

function sourceLabel(source: CrawlerCheck["source"]): string {
  if (source === "explicit") return "Explicit group";
  if (source === "wildcard") return "Wildcard *";
  return "No group";
}

function priorityLabel(priority: Recommendation["priority"]): string {
  if (priority === "high") return "High";
  if (priority === "medium") return "Medium";
  return "Quick win";
}

const pillClass: Record<CrawlerStatus, string> = {
  allowed: "bg-emerald-700/10 text-emerald-800 dark:text-emerald-300",
  restricted: "bg-amber-600/15 text-amber-900 dark:text-amber-200",
  blocked: "bg-red-700/10 text-red-800 dark:text-red-300",
  not_specified: "bg-ink/5 text-ink-soft",
};

const priorityClass: Record<Recommendation["priority"], string> = {
  high: "border-accent/40 bg-[var(--accent-tint)] text-accent",
  medium: "border-line-strong bg-paper text-ink",
  quick_win: "border-line bg-paper text-ink-soft",
};

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.left = "-9999px";
    document.body.appendChild(field);
    field.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    field.remove();
    return ok;
  }
}

function useCopy(text: string) {
  const [state, setState] = useState<"idle" | "copied" | "error">("idle");
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  async function onCopy() {
    const ok = await copyText(text);
    setState(ok ? "copied" : "error");
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 2000);
  }

  const label = state === "copied" ? "Copied" : state === "error" ? "Copy failed" : null;
  return { onCopy, state, label };
}

function ActionButton({
  children,
  onClick,
  copied,
}: {
  children: string;
  onClick: () => void;
  copied?: string | null;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center justify-center gap-1.5 rounded-full border border-line-strong bg-paper px-3 py-2 text-xs font-semibold text-ink-soft transition-colors duration-300 hover:border-accent hover:text-accent"
    >
      {copied === "Copied" ? (
        <Check aria-hidden="true" className="h-3.5 w-3.5" />
      ) : (
        <Copy aria-hidden="true" className="h-3.5 w-3.5" />
      )}
      {copied ?? children}
    </button>
  );
}

function ScoreRing({ score }: { score: number }) {
  return (
    <div
      aria-hidden="true"
      className="grid h-28 w-28 shrink-0 place-items-center rounded-full"
      style={{
        background: `conic-gradient(var(--accent) ${score * 3.6}deg, var(--line) 0deg)`,
      }}
    >
      <div className="grid h-[5.35rem] w-[5.35rem] place-items-center rounded-full bg-paper-raised">
        <span className="font-display text-4xl font-light tracking-tight text-ink">{score}</span>
      </div>
    </div>
  );
}

function CategoryBar({ category }: { category: ScoreCategory }) {
  const width = category.measured ? category.score : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium text-ink">{category.label}</p>
        <p className="font-display text-lg text-ink">{category.measured ? category.score : "n/a"}</p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-accent" style={{ width: `${width}%` }} />
      </div>
      <p className="mt-2 text-pretty text-xs leading-relaxed text-ink-soft">{category.summary}</p>
    </div>
  );
}

function StatusPill({ status }: { status: CrawlerStatus }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-[0.7rem] font-semibold uppercase tracking-wider ${pillClass[status]}`}>
      {statusLabel(status)}
    </span>
  );
}

function BotList({ bots }: { bots: CrawlerCheck[] }) {
  return (
    <ul>
      {bots.map((bot) => (
        <li
          key={bot.token}
          className="flex flex-col gap-2 border-t border-line py-3 first:border-t-0 sm:flex-row sm:items-start sm:justify-between"
        >
          <div>
            <p className="font-medium text-ink">{bot.token}</p>
            <p className="text-sm text-ink-soft">{bot.label}</p>
          </div>
          <div className="sm:max-w-[16rem] sm:text-right">
            <StatusPill status={bot.status} />
            <p className="mt-1 break-words font-mono text-[0.7rem] leading-relaxed text-ink-faint">
              {bot.matchedRule}
            </p>
            <p className="text-[0.7rem] text-ink-faint">{sourceLabel(bot.source)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-ink-faint">{label}</dt>
      <dd className="mt-1 break-words text-sm leading-relaxed text-ink">{value}</dd>
    </div>
  );
}

function feedbackHref(email: string, report: AuditReport): string {
  const body = [
    "I ran the AI Citability Checker on a client site or my own domain.",
    "",
    `URL: ${report.normalizedUrl}`,
    `Overall score: ${report.scores.overall}/100`,
    "",
    "What it caught:",
    "",
    "",
    "What I want added next:",
    "",
  ].join("\n");
  return `mailto:${email}?subject=${encodeURIComponent("AI Citability Checker feedback")}&body=${encodeURIComponent(body)}`;
}

function downloadReport(report: AuditReport) {
  let host = "report";
  try {
    host = new URL(report.normalizedUrl).hostname.replace(/^www\./, "");
  } catch {
    host = "report";
  }
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = `ai-citability-${host}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
}

function AuditResults({
  report,
  email,
  columnTitle,
  columnHref,
  toolUrl,
  pagePath,
}: {
  report: AuditReport;
  email: string;
  columnTitle: string;
  columnHref: string;
  toolUrl: string;
  pagePath: string;
}) {
  const markdown = auditToMarkdown(report, { columnTitle, columnHref, toolUrl });
  const share = typeof window === "undefined"
    ? toolUrl
    : `${window.location.origin}${pagePath}?url=${encodeURIComponent(report.normalizedUrl)}`;
  const copyMarkdown = useCopy(markdown);
  const copyShare = useCopy(share);
  const page = report.page;
  const html = report.html;
  const directiveBits = [
    page.directives.noindex ? "noindex" : null,
    page.directives.nosnippet ? (page.directives.maxSnippet === "0" ? "max-snippet:0" : "nosnippet") : null,
    page.directives.noai ? "noai" : null,
    page.directives.noimageai ? "noimageai" : null,
  ].filter(Boolean);

  return (
    <div className="mt-8 space-y-5" aria-live="polite">
      <section className="rounded-2xl border border-line bg-paper-raised p-5 sm:p-6">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <ScoreRing score={report.scores.overall} />
          <div className="min-w-0 flex-1">
            <p className="eyebrow">AI Citability Readiness Score</p>
            <p className="mt-2 font-display text-3xl font-light tracking-tight text-ink">
              {report.scores.overall}
              <span className="text-lg text-ink-soft"> / 100</span>
              {report.scores.partial ? (
                <span className="ml-3 align-middle text-xs font-semibold uppercase tracking-[0.14em] text-accent">
                  Incomplete
                </span>
              ) : null}
            </p>
            <p className="mt-2 break-all text-sm text-ink-soft">{report.normalizedUrl}</p>
            <p className="mt-2 text-sm leading-relaxed text-ink">
              Detected page type: <span className="font-medium">{report.pageType.label}</span>
            </p>
            <p className="mt-1 text-pretty text-sm leading-relaxed text-ink-soft">{report.pageType.reason}</p>
            {report.scores.partial && report.scores.partialReason ? (
              <p className="mt-3 text-pretty text-sm leading-relaxed text-ink">{report.scores.partialReason}</p>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">{report.scores.formula}</p>
            )}
          </div>
        </div>
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          {report.scores.categories.map((category) => (
            <CategoryBar key={category.id} category={category} />
          ))}
        </div>
        <details className="mt-5 text-sm text-ink-soft">
          <summary className="cursor-pointer font-medium text-ink">How the score is built</summary>
          <div className="mt-3 space-y-4">
            <p>
              Detected page type: {report.pageType.label}. {report.pageType.reason}
            </p>
            {report.scores.categories.map((category) => (
              <div key={category.id}>
                <p className="font-medium text-ink">
                  {category.label}{" "}
                  <span className="font-normal text-ink-faint">
                    ({Math.round(category.weight * 100)}%)
                  </span>
                </p>
                <ul className="mt-1 space-y-1">
                  {category.breakdown.map((item) => (
                    <li key={item.label}>
                      {item.max === 0
                        ? `${item.label}: ${item.detail}`
                        : `${item.label}: ${item.points}/${item.max}. ${item.detail}`}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </details>
        <div className="mt-5 flex flex-wrap gap-2">
          <ActionButton onClick={copyMarkdown.onCopy} copied={copyMarkdown.label}>
            Copy Markdown Client Audit
          </ActionButton>
          <button
            type="button"
            onClick={() => downloadReport(report)}
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-line-strong bg-paper px-3 py-2 text-xs font-semibold text-ink-soft transition-colors duration-300 hover:border-accent hover:text-accent"
          >
            <Download aria-hidden="true" className="h-3.5 w-3.5" />
            Download JSON Report
          </button>
          <ActionButton onClick={copyShare.onCopy} copied={copyShare.label}>
            Copy Share Link
          </ActionButton>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-paper-raised p-5 sm:p-6">
        <h3 className="font-display text-2xl font-light tracking-tight text-ink">Prioritized fixes</h3>
        <ol className="mt-4 space-y-4">
          {report.recommendations.map((item) => (
            <li key={item.title} className="border-t border-line pt-4 first:border-t-0 first:pt-0">
              <span className={`inline-flex rounded-full border px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-wider ${priorityClass[item.priority]}`}>
                {priorityLabel(item.priority)}
              </span>
              <p className="mt-2 font-medium text-ink">{item.title}</p>
              <p className="mt-1 text-pretty text-sm leading-relaxed text-ink-soft">{item.detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-2xl border border-line bg-paper-raised p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h3 className="font-display text-2xl font-light tracking-tight text-ink">AI crawler access</h3>
          <p className="text-xs text-ink-faint">
            robots.txt HTTP {report.robots.httpStatus ?? "n/a"} · path {report.robots.testedPath}
          </p>
        </div>
        {report.robots.error ? <p className="mt-3 text-sm text-ink-soft">{report.robots.error}</p> : null}
        <h4 className="mt-6 text-sm font-semibold text-ink">AI Search & Retrieval Bots</h4>
        <p className="mt-1 text-sm leading-relaxed text-ink-soft">
          Blocking these hurts live citations. They fetch a page when an answer is generated.
        </p>
        <div className="mt-2">
          <BotList bots={report.robots.searchBots} />
        </div>
        <h4 className="mt-6 text-sm font-semibold text-ink">AI Training Bots</h4>
        <p className="mt-1 text-sm leading-relaxed text-ink-soft">
          These bots collect pages for training or bulk use. Blocking them is a separate choice from live citations.
        </p>
        <div className="mt-2">
          <BotList bots={report.robots.trainingBots} />
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-paper-raised p-5 sm:p-6">
        <h3 className="font-display text-2xl font-light tracking-tight text-ink">Fetched vs. Cited Signals</h3>
        <p className="mt-2 text-pretty text-sm leading-relaxed text-ink-soft">
          Why these signals matter:{" "}
          <a
            href={columnHref}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:text-accent hover:decoration-accent"
          >
            {columnTitle}
          </a>
          . A fetch is not a citation.
        </p>

        <h4 className="mt-6 text-sm font-semibold text-ink">HTTP, headers, and canonical</h4>
        <dl className="mt-3 grid gap-4 sm:grid-cols-2">
          <Fact label="HTTP status" value={page.httpStatus === null ? "Not fetched" : String(page.httpStatus)} />
          <Fact label="Response time" value={page.responseTimeMs === null ? "Unknown" : `${page.responseTimeMs} ms`} />
          <Fact label="Redirects" value={String(page.redirectCount)} />
          <Fact label="Final URL" value={page.finalUrl ?? "Unknown"} />
          <Fact label="X-Robots-Tag" value={page.xRobotsTag ?? "None"} />
          <Fact label="Meta robots" value={page.metaRobots ?? "None"} />
          <Fact label="Meta googlebot" value={page.metaGooglebot ?? "None"} />
          <Fact
            label="Directives"
            value={directiveBits.length ? directiveBits.join(", ") : "No noindex, nosnippet, or noai"}
          />
          <Fact
            label="Canonical"
            value={
              page.canonical
                ? `${page.canonical}${page.canonicalMatches === true ? " (matches)" : page.canonicalMatches === false ? " (does not match)" : ""}`
                : "None"
            }
          />
          <Fact label="Title" value={page.title ?? "None"} />
          <Fact label="Meta description" value={page.description ?? "None"} />
        </dl>

        <h4 className="mt-6 text-sm font-semibold text-ink">Server-rendered HTML</h4>
        {html ? (
          <dl className="mt-3 grid gap-4 sm:grid-cols-2">
            <Fact label="Visible words" value={String(html.wordCount)} />
            <Fact label="JavaScript shell" value={html.likelyJsShell ? "Likely" : "No"} />
            <Fact label="H1" value={html.h1Count === 0 ? "None" : `${html.h1Count}: ${html.h1Texts.join(" | ")}`} />
            <Fact label="H2 and H3" value={`${html.h2Count} H2, ${html.h3Count} H3`} />
            <Fact label="main" value={html.mainPresent ? "Present" : "Missing"} />
            <Fact label="article" value={html.articlePresent ? "Present" : "Missing"} />
          </dl>
        ) : (
          <p className="mt-2 text-sm text-ink-soft">Not measured. The page HTML was not readable.</p>
        )}

        <h4 className="mt-6 text-sm font-semibold text-ink">JSON-LD schema and attribution</h4>
        {html ? (
          <dl className="mt-3 grid gap-4 sm:grid-cols-2">
            <Fact label="Detected page type" value={html.pageType.label} />
            <Fact label="Open Graph og:type" value={html.ogType ?? "None"} />
            <Fact label="Types" value={html.jsonLdTypes.length ? html.jsonLdTypes.join(", ") : "None"} />
            <Fact label="Blocks parsed" value={`${html.jsonLdBlocks} found, ${html.jsonLdParseErrors} unreadable`} />
            <Fact label="Author" value={html.author ? "Present" : "Missing"} />
            <Fact label="Publisher" value={html.publisher ? "Present" : "Missing"} />
            <Fact label="sameAs" value={html.sameAs ? "Present" : "Missing"} />
            <Fact
              label="Dates"
              value={
                html.pageType.id === "article"
                  ? `datePublished ${html.datePublished ? "yes" : "no"}, dateModified ${html.dateModified ? "yes" : "no"}`
                  : `Not required for this page type. datePublished ${html.datePublished ? "yes" : "no"}, dateModified ${html.dateModified ? "yes" : "no"}`
              }
            />
          </dl>
        ) : (
          <p className="mt-2 text-sm text-ink-soft">Not measured. The page HTML was not readable.</p>
        )}

        <h4 className="mt-6 text-sm font-semibold text-ink">llms.txt</h4>
        <dl className="mt-3 grid gap-4 sm:grid-cols-2">
          <Fact
            label="llms.txt"
            value={
              report.llms.llmsTxt.valid
                ? `Valid markdown, HTTP ${report.llms.llmsTxt.httpStatus}, ${report.llms.llmsTxt.lineCount} lines, ${report.llms.llmsTxt.linkCount} links${report.llms.llmsTxt.h1 ? `. H1: ${report.llms.llmsTxt.h1}` : ""}`
                : report.llms.llmsTxt.soft404
                  ? `HTML response (HTTP ${report.llms.llmsTxt.httpStatus}), not counted`
                  : `Not found (HTTP ${report.llms.llmsTxt.httpStatus ?? "n/a"})`
            }
          />
          <Fact
            label="llms-full.txt"
            value={
              report.llms.llmsFullTxt.valid
                ? `Valid markdown, HTTP ${report.llms.llmsFullTxt.httpStatus}, ${report.llms.llmsFullTxt.lineCount} lines`
                : report.llms.llmsFullTxt.soft404
                  ? `HTML response (HTTP ${report.llms.llmsFullTxt.httpStatus}), not counted`
                  : `Not found (HTTP ${report.llms.llmsFullTxt.httpStatus ?? "n/a"})`
            }
          />
        </dl>

        <h4 className="mt-6 text-sm font-semibold text-ink">Citability elements</h4>
        {html ? (
          <dl className="mt-3 grid gap-4 sm:grid-cols-2">
            <Fact label="Lists" value={String(html.listCount)} />
            <Fact label="Tables" value={String(html.tableCount)} />
            <Fact
              label="Outbound domains"
              value={
                html.externalDomainCount === 0
                  ? "None"
                  : `${html.externalDomainCount}: ${html.externalDomains.join(", ")}`
              }
            />
            <Fact
              label="Paragraphs"
              value={`${html.paragraphCount} total, ${html.conciseParagraphCount} concise (20 to 80 words)`}
            />
            <Fact label="time element" value={html.hasTimeElement ? "Present" : "Missing"} />
            <Fact label="article:published_time" value={html.publishedTime ?? "None"} />
          </dl>
        ) : (
          <p className="mt-2 text-sm text-ink-soft">Not measured. The page HTML was not readable.</p>
        )}
      </section>

      <aside className="rounded-2xl border border-accent/30 bg-[var(--accent-tint)] p-5 sm:p-6">
        <p className="text-pretty text-base leading-relaxed text-ink">
          Ran this on a client site or your own domain? Tell me what it caught or what check you want added next.
        </p>
        <a
          href={feedbackHref(email, report)}
          className="mt-4 inline-flex items-center justify-center rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-paper transition-colors duration-300 hover:bg-accent"
        >
          Email feedback
        </a>
      </aside>
    </div>
  );
}

export function AiAuditTool({
  email,
  columnTitle,
  columnHref,
  toolUrl,
  pagePath = "/ai-search-measurement-kit",
  embedded = false,
}: {
  email: string;
  columnTitle: string;
  columnHref: string;
  toolUrl: string;
  pagePath?: string;
  embedded?: boolean;
}) {
  const [urlInput, setUrlInput] = useState("");
  const [report, setReport] = useState<AuditReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function run(raw: string, external?: AbortSignal) {
    const value = raw.trim();
    if (!value) {
      setError("Enter a URL to audit.");
      return;
    }
    const id = ++activeRequest;
    setLoading(true);
    setError(null);
    const timeout = new AbortController();
    const timer = window.setTimeout(() => timeout.abort(), 20_000);
    if (external) {
      if (external.aborted) timeout.abort();
      else external.addEventListener("abort", () => timeout.abort(), { once: true });
    }

    try {
      const response = await fetch("/api/ai-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: value }),
        signal: timeout.signal,
      });
      const data = (await response.json().catch(() => null)) as AuditResponse | null;
      if (id !== activeRequest) return;
      if (!data || data.ok !== true) {
        setReport(null);
        setError(data && data.ok === false ? data.error : "The audit did not return a report. Try again.");
        return;
      }
      setReport(data);
      setUrlInput(data.normalizedUrl);
      window.history.replaceState(
        null,
        "",
        `${pagePath}?url=${encodeURIComponent(data.normalizedUrl)}`,
      );
    } catch (caught) {
      if (id !== activeRequest) return;
      if (external?.aborted) return;
      const aborted = caught instanceof DOMException && caught.name === "AbortError";
      setError(aborted ? "The audit took too long. Try again." : "The audit request failed. Try again.");
    } finally {
      window.clearTimeout(timer);
      if (id === activeRequest) setLoading(false);
    }
  }

  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get("url");
    if (!initial) return;
    const controller = new AbortController();
    setUrlInput(initial);
    void runRef.current(initial, controller.signal);
    return () => controller.abort();
  }, []);

  const Root = embedded ? "div" : "section";

  return (
    <Root id={embedded ? undefined : "audit"} aria-labelledby="audit-title" className="scroll-mt-32">
      <h2 id="audit-title" className="font-display text-3xl font-light tracking-tight text-ink sm:text-4xl">
        Live URL AI Crawler & Citability Checker
      </h2>
      <p className="mt-3 max-w-2xl text-pretty leading-relaxed text-ink-soft">
        Paste a URL. In a few seconds you get crawler access, server-rendered text, schema, and a citability score. No login.
      </p>
      <form
        className="mt-5"
        onSubmit={(event) => {
          event.preventDefault();
          void run(urlInput);
        }}
      >
        <label htmlFor="audit-url" className="text-sm font-medium text-ink">
          URL to audit
        </label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            id="audit-url"
            name="url"
            type="text"
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="https://example.com/your-article"
            value={urlInput}
            onChange={(event) => setUrlInput(event.target.value)}
            className="min-w-0 flex-1 rounded-full border border-line-strong bg-paper-raised px-4 py-3 text-base text-ink outline-none placeholder:text-ink-faint"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center rounded-full bg-ink px-5 py-3 text-sm font-semibold text-paper transition-colors duration-300 hover:bg-accent disabled:cursor-wait disabled:opacity-70"
          >
            {loading ? "Auditing..." : "Run AI Audit"}
          </button>
        </div>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-ink-faint">Examples</span>
        {EXAMPLES.map((example) => (
          <button
            key={example.url}
            type="button"
            disabled={loading}
            onClick={() => {
              setUrlInput(example.url);
              void run(example.url);
            }}
            className="rounded-full border border-line-strong bg-paper px-3 py-1.5 text-xs font-semibold text-ink-soft transition-colors duration-300 hover:border-accent hover:text-accent disabled:opacity-60"
          >
            {example.label}
          </button>
        ))}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-ink-faint">
        Fetches use SnketDesaiAIAudit/1.0 and a 7 second timeout. The audit never pretends to be Googlebot. Reports are not stored.
      </p>
      {loading ? (
        <p className="mt-4 text-sm text-ink-soft" role="status">
          Checking robots.txt, llms.txt, and the page HTML. This usually takes a few seconds.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-4 rounded-xl border border-accent/40 bg-[var(--accent-tint)] px-4 py-3 text-sm text-ink">
          {error}
        </p>
      ) : null}
      {report ? (
        <AuditResults
          report={report}
          email={email}
          columnTitle={columnTitle}
          columnHref={columnHref}
          toolUrl={toolUrl}
          pagePath={pagePath}
        />
      ) : null}
    </Root>
  );
}

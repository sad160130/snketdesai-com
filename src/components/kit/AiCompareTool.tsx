"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, Check, Copy, Download } from "lucide-react";
import {
  blockedSideLabel,
  buildComparison,
  comparisonToMarkdown,
  htmlFetchCallout,
  pageBlockReason,
  pillarDeltaLabel,
  publishDateLabel,
  type ComparisonReport,
  type CrawlerDiff,
  type GapImpact,
  type PriorityGap,
} from "@/lib/ai-audit/compare";
import { sameAuditPage } from "@/lib/ai-audit/identity";
import type { AuditReport, CrawlerStatus, HtmlReport } from "@/lib/ai-audit/types";

const PRESETS = [
  {
    label: "snketdesai.com vs spoteasy.com",
    url: "https://www.snketdesai.com",
    competitor: "https://spoteasy.com",
  },
  {
    label: "spoteasy.com vs moz.com/blog",
    url: "https://spoteasy.com",
    competitor: "https://moz.com/blog",
  },
] as const;

const impactClass: Record<GapImpact, string> = {
  high: "border-accent/40 bg-[var(--accent-tint)] text-accent",
  medium: "border-line-strong bg-paper text-ink",
  low: "border-line bg-paper text-ink-soft",
};

const statusClass: Record<CrawlerStatus, string> = {
  allowed: "bg-emerald-700/10 text-emerald-800 dark:text-emerald-300",
  restricted: "bg-amber-600/15 text-amber-900 dark:text-amber-200",
  blocked: "bg-red-700/10 text-red-800 dark:text-red-300",
  not_specified: "bg-ink/5 text-ink-soft",
};

let activeRequest = 0;

function statusLabel(status: CrawlerStatus): string {
  if (status === "allowed") return "Allowed";
  if (status === "blocked") return "Blocked";
  if (status === "restricted") return "Restricted";
  return "Not specified";
}

function impactLabel(impact: GapImpact): string {
  if (impact === "high") return "High";
  if (impact === "medium") return "Medium";
  return "Low";
}

function hostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function asUrl(value: string): URL | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
}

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
  return { onCopy, label };
}

function ActionButton({ children, onClick, copied }: { children: string; onClick: () => void; copied?: string | null }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center justify-center gap-1.5 rounded-full border border-line-strong bg-paper px-3 py-2 text-xs font-semibold text-ink-soft transition-colors duration-300 hover:border-accent hover:text-accent"
    >
      {copied === "Copied" ? <Check aria-hidden="true" className="h-3.5 w-3.5" /> : <Copy aria-hidden="true" className="h-3.5 w-3.5" />}
      {copied ?? children}
    </button>
  );
}

function sharePath(pagePath: string, includeModeParam: boolean, url: string, competitor: string): string {
  const params = new URLSearchParams();
  if (includeModeParam) params.set("mode", "compare");
  params.set("url", url);
  params.set("competitor", competitor);
  return `${pagePath}?${params.toString()}`;
}

function htmlText(report: AuditReport, read: (html: HtmlReport) => string): string {
  if (!report.html || !report.page.readable) return blockedSideLabel(pageBlockReason(report));
  return read(report.html);
}

function llmsLabel(report: AuditReport, full = false): string {
  const file = full ? report.llms.llmsFullTxt : report.llms.llmsTxt;
  if (file.valid) return full ? "Present" : `Present, ${file.lineCount} lines`;
  if (file.soft404) return `HTML (HTTP ${file.httpStatus ?? "200"})`;
  return file.httpStatus === null ? "Not fetched" : `HTTP ${file.httpStatus}`;
}

function GapList({ title, gaps }: { title: string; gaps: PriorityGap[] }) {
  if (gaps.length === 0) return null;
  return (
    <section className="rounded-2xl border border-line bg-paper-raised p-5 sm:p-6">
      <h3 className="font-display text-2xl font-light tracking-tight text-ink">{title}</h3>
      <ol className="mt-4 space-y-4">
        {gaps.map((gap) => (
          <li key={`${gap.leader}-${gap.title}`} className="border-t border-line pt-4 first:border-t-0 first:pt-0">
            <span className={`inline-flex rounded-full border px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-wider ${impactClass[gap.impact]}`}>
              {impactLabel(gap.impact)}
            </span>
            <p className="mt-2 font-medium text-ink">{gap.title}</p>
            <p className="mt-1 text-pretty text-sm leading-relaxed text-ink-soft">{gap.detail}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function CompareResults({
  report,
  columnTitle,
  columnHref,
  share,
}: {
  report: ComparisonReport;
  columnTitle: string;
  columnHref: string;
  share: string;
}) {
  const [differencesOnly, setDifferencesOnly] = useState(true);
  const markdown = comparisonToMarkdown(report, { columnTitle, columnHref, toolUrl: share });
  const copyMarkdown = useCopy(markdown);
  const copyShare = useCopy(share);
  const yours = report.yourAudit;
  const competitor = report.competitorAudit;
  const youLead = report.priorityGaps.filter((gap) => gap.leader === "yours");
  const theyLead = report.priorityGaps.filter((gap) => gap.leader === "competitor");
  const visibleBots = differencesOnly ? report.crawlerDiffs.filter((row) => row.differs) : report.crawlerDiffs;
  const diffCount = report.crawlerDiffs.filter((row) => row.differs).length;

  function downloadJson() {
    const yourHost = hostLabel(yours.normalizedUrl);
    const theirHost = hostLabel(competitor.normalizedUrl);
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = `ai-citability-diff-${yourHost}-vs-${theirHost}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(href);
  }

  const metrics: { label: string; yours: string; competitor: string }[] = [
    {
      label: "Detected page type",
      yours: yours.html?.pageType.label ?? yours.pageType.label,
      competitor: competitor.html?.pageType.label ?? competitor.pageType.label,
    },
    { label: "Visible words", yours: htmlText(yours, (html) => String(html.wordCount)), competitor: htmlText(competitor, (html) => String(html.wordCount)) },
    {
      label: "Headings",
      yours: htmlText(yours, (html) => `${html.h1Count} H1, ${html.h2Count} H2, ${html.h3Count} H3`),
      competitor: htmlText(competitor, (html) => `${html.h1Count} H1, ${html.h2Count} H2, ${html.h3Count} H3`),
    },
    { label: "Lists", yours: htmlText(yours, (html) => String(html.listCount)), competitor: htmlText(competitor, (html) => String(html.listCount)) },
    { label: "Tables", yours: htmlText(yours, (html) => String(html.tableCount)), competitor: htmlText(competitor, (html) => String(html.tableCount)) },
    { label: "Numbers", yours: htmlText(yours, (html) => String(html.numberCount)), competitor: htmlText(competitor, (html) => String(html.numberCount)) },
    {
      label: "Outbound domains",
      yours: htmlText(yours, (html) => String(html.externalDomainCount)),
      competitor: htmlText(competitor, (html) => String(html.externalDomainCount)),
    },
    {
      label: "JSON-LD types",
      yours: htmlText(yours, (html) => (html.jsonLdTypes.length ? html.jsonLdTypes.join(", ") : "None")),
      competitor: htmlText(competitor, (html) => (html.jsonLdTypes.length ? html.jsonLdTypes.join(", ") : "None")),
    },
    { label: "/llms.txt", yours: llmsLabel(yours), competitor: llmsLabel(competitor) },
    { label: "/llms-full.txt", yours: llmsLabel(yours, true), competitor: llmsLabel(competitor, true) },
    {
      label: "HTTP status",
      yours: yours.page.httpStatus === null ? "Not fetched" : String(yours.page.httpStatus),
      competitor: competitor.page.httpStatus === null ? "Not fetched" : String(competitor.page.httpStatus),
    },
    {
      label: "Canonical",
      yours: yours.page.readable ? (yours.page.canonical ?? "None") : blockedSideLabel(pageBlockReason(yours)),
      competitor: competitor.page.readable ? (competitor.page.canonical ?? "None") : blockedSideLabel(pageBlockReason(competitor)),
    },
    { label: "Author", yours: htmlText(yours, (html) => (html.author ? "Present" : "Missing")), competitor: htmlText(competitor, (html) => (html.author ? "Present" : "Missing")) },
    {
      label: "Publish date",
      yours: htmlText(yours, (html) => publishDateLabel(html)),
      competitor: htmlText(competitor, (html) => publishDateLabel(html)),
    },
  ];

  const banner =
    report.winner === "yours" ? "You lead" : report.winner === "competitor" ? "Competitor leads" : "Scores are tied";

  return (
    <div className="mt-8 space-y-5" aria-live="polite">
      <section className="rounded-2xl border border-line bg-paper-raised p-5 sm:p-6">
        <p className="eyebrow">{banner}</p>
        <div className="mt-4 grid gap-6 sm:grid-cols-2">
          <ScoreBlock label="Your URL" score={yours.scores.overall} host={hostLabel(yours.normalizedUrl)} partial={yours.scores.partial} />
          <ScoreBlock label="Competitor" score={competitor.scores.overall} host={hostLabel(competitor.normalizedUrl)} partial={competitor.scores.partial} />
        </div>
        <p className="mt-4 text-sm leading-relaxed text-ink-soft">
          Detected page type: you {yours.pageType.label}, competitor {competitor.pageType.label}. Schema and date checks follow each page type.
        </p>
        <p className="mt-4 inline-flex rounded-full border border-line-strong px-3 py-1 text-sm font-semibold text-ink">
          Delta {report.scoreDelta > 0 ? `+${report.scoreDelta}` : report.scoreDelta}
        </p>
        <p className="mt-3 text-pretty text-base leading-relaxed text-ink">{report.verdict}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <ActionButton onClick={copyMarkdown.onCopy} copied={copyMarkdown.label}>
            Copy Markdown Competitor Brief
          </ActionButton>
          <ActionButton onClick={copyShare.onCopy} copied={copyShare.label}>
            Copy Shareable Link
          </ActionButton>
          <button
            type="button"
            onClick={downloadJson}
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-line-strong bg-paper px-3 py-2 text-xs font-semibold text-ink-soft transition-colors duration-300 hover:border-accent hover:text-accent"
          >
            <Download aria-hidden="true" className="h-3.5 w-3.5" />
            Export JSON
          </button>
        </div>
      </section>

      {report.winner === "competitor" ? (
        <>
          <GapList title="Why they're winning" gaps={theyLead} />
          <GapList title="Where you lead" gaps={youLead} />
        </>
      ) : report.winner === "yours" ? (
        <>
          <GapList title="Where you lead and what to protect" gaps={youLead} />
          <GapList title="Where they still lead" gaps={theyLead} />
        </>
      ) : (
        <>
          <GapList title="Where you lead" gaps={youLead} />
          <GapList title="Where the competitor leads" gaps={theyLead} />
        </>
      )}

      <section className="rounded-2xl border border-line bg-paper-raised p-5 sm:p-6">
        <h3 className="font-display text-2xl font-light tracking-tight text-ink">Pillar breakdown</h3>
        <PillarCallout report={report} />
        <div className="mt-5 grid gap-5">
          {report.categoryDeltas.map((pillar) => (
            <div key={pillar.id}>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium text-ink">{pillar.label}</p>
                <p
                  className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                    pillar.yourMeasured && pillar.competitorMeasured
                      ? "border-line-strong text-ink"
                      : "border-line text-ink-faint"
                  }`}
                >
                  {pillarDeltaLabel(pillar)}
                </p>
              </div>
              <DualBar
                label="You"
                value={pillar.yourMeasured ? pillar.yours : 0}
                display={pillar.yourMeasured ? String(pillar.yours) : blockedSideLabel(pillar.yourBlockReason)}
                muted={!pillar.yourMeasured}
                tone="you"
              />
              <DualBar
                label="Competitor"
                value={pillar.competitorMeasured ? pillar.competitor : 0}
                display={pillar.competitorMeasured ? String(pillar.competitor) : blockedSideLabel(pillar.competitorBlockReason)}
                muted={!pillar.competitorMeasured}
                tone="them"
              />
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-paper-raised p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h3 className="font-display text-2xl font-light tracking-tight text-ink">13-bot crawler access</h3>
          <button
            type="button"
            onClick={() => setDifferencesOnly((value) => !value)}
            className="rounded-full border border-line-strong px-3 py-1.5 text-xs font-semibold text-ink-soft transition-colors duration-300 hover:border-accent hover:text-accent"
            aria-pressed={differencesOnly}
          >
            {differencesOnly ? "Show all 13 bots" : "Show differences only"}
          </button>
        </div>
        <p className="mt-2 text-sm text-ink-soft">
          {diffCount === 0 ? "All 13 bots have the same access on both URLs." : `${diffCount} of 13 bots differ.`}
        </p>
        {visibleBots.length === 0 ? null : <BotTable rows={visibleBots} />}
      </section>

      <section className="rounded-2xl border border-line bg-paper-raised p-5 sm:p-6">
        <h3 className="font-display text-2xl font-light tracking-tight text-ink">Extractability, schema, and citability</h3>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">Side-by-side extractability, schema, and citability metrics</caption>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="py-2 pr-3 font-semibold text-ink">Metric</th>
                <th scope="col" className="py-2 pr-3 font-semibold text-ink">You</th>
                <th scope="col" className="py-2 font-semibold text-ink">Competitor</th>
              </tr>
            </thead>
            <tbody>
              {metrics.map((row) => (
                <tr key={row.label} className="border-t border-line">
                  <th scope="row" className="py-3 pr-3 align-top font-medium text-ink">{row.label}</th>
                  <td className="py-3 pr-3 align-top text-ink-soft">{row.yours}</td>
                  <td className="py-3 align-top text-ink-soft">{row.competitor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function ScoreBlock({ label, score, host, partial }: { label: string; score: number; host: string; partial: boolean }) {
  return (
    <div>
      <p className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-ink-faint">{label}</p>
      <p className="mt-1 font-display text-5xl font-light tracking-tight text-ink">
        {score}
        <span className="text-lg text-ink-soft"> / 100</span>
      </p>
      <p className="mt-1 break-all text-sm text-ink-soft">{host}</p>
      {partial ? <p className="mt-1 text-xs font-semibold uppercase tracking-[0.14em] text-accent">Incomplete</p> : null}
    </div>
  );
}

function PillarCallout({ report }: { report: ComparisonReport }) {
  const note = htmlFetchCallout(report);
  if (!note) return null;
  return (
    <p className="mt-3 rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm leading-relaxed text-ink-soft">{note}</p>
  );
}

function DualBar({
  label,
  value,
  display,
  muted = false,
  tone,
}: {
  label: string;
  value: number;
  display: string;
  muted?: boolean;
  tone: "you" | "them";
}) {
  return (
    <div className="mt-2 grid grid-cols-[5.5rem_1fr_auto] items-center gap-2">
      <p className="text-xs text-ink-soft">{label}</p>
      <div className="h-1.5 overflow-hidden rounded-full bg-line">
        <div className={`h-full rounded-full ${tone === "you" ? "bg-accent" : "bg-ink/45"}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
      <p className={`min-w-8 text-right text-xs font-medium ${muted ? "text-ink-faint" : "text-ink"}`}>{display}</p>
    </div>
  );
}

function BotTable({ rows }: { rows: CrawlerDiff[] }) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">AI crawler access for your URL and the competitor</caption>
        <thead>
          <tr className="border-b border-line">
            <th scope="col" className="py-2 pr-3 font-semibold text-ink">Bot</th>
            <th scope="col" className="py-2 pr-3 font-semibold text-ink">You</th>
            <th scope="col" className="py-2 font-semibold text-ink">Competitor</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.token} className={`border-t border-line ${row.differs ? "bg-[var(--accent-tint)]/40" : ""}`}>
              <th scope="row" className="py-3 pr-3 align-top">
                <span className="block font-medium text-ink">{row.token}</span>
                <span className="block text-xs text-ink-faint">{row.category === "search" ? "Search" : "Training"}</span>
              </th>
              <td className="py-3 pr-3 align-top">
                <span className={`inline-flex rounded-full px-2.5 py-1 text-[0.7rem] font-semibold uppercase tracking-wider ${statusClass[row.yours.status]}`}>
                  {statusLabel(row.yours.status)}
                </span>
              </td>
              <td className="py-3 align-top">
                <span className={`inline-flex rounded-full px-2.5 py-1 text-[0.7rem] font-semibold uppercase tracking-wider ${statusClass[row.competitor.status]}`}>
                  {statusLabel(row.competitor.status)}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AiCompareTool({
  pagePath,
  includeModeParam,
  columnTitle,
  columnHref,
}: {
  pagePath: string;
  includeModeParam: boolean;
  columnTitle: string;
  columnHref: string;
}) {
  const [yourUrl, setYourUrl] = useState("");
  const [competitorUrl, setCompetitorUrl] = useState("");
  const [report, setReport] = useState<ComparisonReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function remember(url: string, competitor: string) {
    window.history.replaceState(null, "", sharePath(pagePath, includeModeParam, url, competitor));
  }

  async function run(rawUrl: string, rawCompetitor: string, external?: AbortSignal) {
    const url = rawUrl.trim();
    const competitor = rawCompetitor.trim();
    if (!url) {
      setError("Enter your URL.");
      return;
    }
    if (!competitor) {
      setError("Enter a competitor URL.");
      return;
    }
    const left = asUrl(url);
    const right = asUrl(competitor);
    if (left && right && sameAuditPage(left, right)) {
      setError("Those two URLs are the same page. Enter a competitor URL that is different from yours.");
      return;
    }

    const id = ++activeRequest;
    setLoading(true);
    setError(null);
    const timeout = new AbortController();
    const timer = window.setTimeout(() => timeout.abort(), 25_000);
    if (external) {
      if (external.aborted) timeout.abort();
      else external.addEventListener("abort", () => timeout.abort(), { once: true });
    }

    try {
      const response = await fetch("/api/ai-compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, competitorUrl: competitor }),
        signal: timeout.signal,
      });
      const data = (await response.json().catch(() => null)) as ComparisonReport | { ok: false; error: string } | null;
      if (id !== activeRequest) return;
      if (!data || data.ok !== true) {
        setReport(null);
        setError(data && data.ok === false ? data.error : "The comparison did not return a report. Try again.");
        return;
      }
      setReport(data);
      setYourUrl(data.yourAudit.normalizedUrl);
      setCompetitorUrl(data.competitorAudit.normalizedUrl);
      remember(data.yourAudit.normalizedUrl, data.competitorAudit.normalizedUrl);
    } catch (caught) {
      if (id !== activeRequest) return;
      if (external?.aborted) return;
      const aborted = caught instanceof DOMException && caught.name === "AbortError";
      setError(aborted ? "The comparison took too long. Try again." : "The comparison request failed. Try again.");
    } finally {
      window.clearTimeout(timer);
      if (id === activeRequest) setLoading(false);
    }
  }

  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const url = params.get("url");
    const competitor = params.get("competitor") ?? params.get("competitorUrl");
    if (url) setYourUrl(url);
    if (competitor) setCompetitorUrl(competitor);
    if (!url || !competitor) return;
    const controller = new AbortController();
    void runRef.current(url, competitor, controller.signal);
    return () => controller.abort();
  }, []);

  function swap() {
    const nextYour = competitorUrl;
    const nextCompetitor = yourUrl;
    setYourUrl(nextYour);
    setCompetitorUrl(nextCompetitor);
    if (!report) return;
    const flipped = buildComparison(report.competitorAudit, report.yourAudit);
    setReport(flipped);
    remember(flipped.yourAudit.normalizedUrl, flipped.competitorAudit.normalizedUrl);
  }

  const share = report
    ? `${typeof window === "undefined" ? "" : window.location.origin}${sharePath(pagePath, includeModeParam, report.yourAudit.normalizedUrl, report.competitorAudit.normalizedUrl)}`
    : pagePath;

  return (
    <div>
      <h2 className="font-display text-3xl font-light tracking-tight text-ink sm:text-4xl">Side-by-Side Competitor AI Citability Diff</h2>
      <p className="mt-3 max-w-2xl text-pretty leading-relaxed text-ink-soft">
        Paste your URL and a competitor URL. Both are fetched in parallel with the same checks as the single-URL audit. No login.
      </p>
      <form
        className="mt-5"
        onSubmit={(event) => {
          event.preventDefault();
          void run(yourUrl, competitorUrl);
        }}
      >
        <div className="grid gap-3">
          <div>
            <label htmlFor="compare-your-url" className="text-sm font-medium text-ink">
              Your URL
            </label>
            <input
              id="compare-your-url"
              name="url"
              type="text"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="https://example.com/your-article"
              value={yourUrl}
              onChange={(event) => setYourUrl(event.target.value)}
              className="mt-2 w-full rounded-full border border-line-strong bg-paper-raised px-4 py-3 text-base text-ink outline-none placeholder:text-ink-faint"
            />
          </div>
          <div>
            <button
              type="button"
              onClick={swap}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-full border border-line-strong px-3 py-1.5 text-xs font-semibold text-ink-soft transition-colors duration-300 hover:border-accent hover:text-accent disabled:opacity-60"
            >
              <ArrowLeftRight aria-hidden="true" className="h-3.5 w-3.5" />
              Swap URLs
            </button>
          </div>
          <div>
            <label htmlFor="compare-competitor-url" className="text-sm font-medium text-ink">
              Competitor URL
            </label>
            <input
              id="compare-competitor-url"
              name="competitor"
              type="text"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="https://competitor.com/their-article"
              value={competitorUrl}
              onChange={(event) => setCompetitorUrl(event.target.value)}
              className="mt-2 w-full rounded-full border border-line-strong bg-paper-raised px-4 py-3 text-base text-ink outline-none placeholder:text-ink-faint"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center rounded-full bg-ink px-5 py-3 text-sm font-semibold text-paper transition-colors duration-300 hover:bg-accent disabled:cursor-wait disabled:opacity-70 sm:w-auto"
          >
            {loading ? "Comparing..." : "Compare URLs"}
          </button>
        </div>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-ink-faint">Examples</span>
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            disabled={loading}
            onClick={() => {
              setYourUrl(preset.url);
              setCompetitorUrl(preset.competitor);
              void run(preset.url, preset.competitor);
            }}
            className="rounded-full border border-line-strong bg-paper px-3 py-1.5 text-xs font-semibold text-ink-soft transition-colors duration-300 hover:border-accent hover:text-accent disabled:opacity-60"
          >
            {preset.label}
          </button>
        ))}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-ink-faint">
        Both fetches use SnketDesaiAIAudit/1.0 and a 7 second timeout per request. The audit never pretends to be Googlebot. Reports are not stored.
      </p>
      {loading ? (
        <p className="mt-4 text-sm text-ink-soft" role="status">
          Comparing both URLs. This usually takes a few seconds.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-4 rounded-xl border border-accent/40 bg-[var(--accent-tint)] px-4 py-3 text-sm text-ink">
          {error}
        </p>
      ) : null}
      {report ? <CompareResults report={report} columnTitle={columnTitle} columnHref={columnHref} share={share} /> : null}
    </div>
  );
}

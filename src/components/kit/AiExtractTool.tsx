"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { extractionToBrief, type ExtractionReport, type PassageSection, type PassageVerdict } from "@/lib/ai-audit/extract";

const PRESETS = [
  { label: "snketdesai.com", url: "https://www.snketdesai.com" },
  { label: "Wikipedia: SEO", url: "https://en.wikipedia.org/wiki/Search_engine_optimization" },
] as const;

type Filter = "all" | "work" | "ready";
type View = "passages" | "markdown";

const verdictClass: Record<PassageVerdict, string> = {
  "Citation-Ready": "bg-emerald-700/10 text-emerald-800 dark:text-emerald-300",
  "Needs Tightening": "bg-amber-600/15 text-amber-900 dark:text-amber-200",
  "Low Citability / Fluff": "bg-red-700/10 text-red-800 dark:text-red-300",
};

const riskClass = {
  Low: "bg-emerald-700/10 text-emerald-800 dark:text-emerald-300",
  Medium: "bg-amber-600/15 text-amber-900 dark:text-amber-200",
  High: "bg-red-700/10 text-red-800 dark:text-red-300",
};

let activeRequest = 0;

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

function shareQuery(pagePath: string, includeModeParam: boolean, url: string, query: string): string {
  const params = new URLSearchParams();
  if (includeModeParam) params.set("mode", "extract");
  params.set("url", url);
  if (query.trim()) params.set("q", query.trim());
  return `${pagePath}?${params.toString()}`;
}

function Signal({ on, label }: { on: boolean; label: string }) {
  return (
    <span className={`inline-flex rounded-full border px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-wider ${on ? "border-line-strong text-ink" : "border-line text-ink-faint"}`}>
      {label}: {on ? "Yes" : "No"}
    </span>
  );
}

function SectionCard({ section }: { section: PassageSection }) {
  return (
    <article className="rounded-2xl border border-line bg-paper-raised p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="font-display text-2xl font-light tracking-tight text-ink">{section.heading}</h3>
        <p className="font-display text-3xl font-light text-ink">
          {section.score}
          <span className="text-base text-ink-soft"> / 100</span>
        </p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <span className={`inline-flex rounded-full px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-wider ${verdictClass[section.verdict]}`}>
          {section.verdict}
        </span>
        <span className="inline-flex rounded-full border border-line px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-wider text-ink-soft">
          {section.wordCount} words
        </span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Signal on={section.signals.answerFirst} label="Answer-first" />
        <Signal on={section.signals.facts} label="Facts and stats" />
        <Signal on={section.signals.quotableLength} label="Quotable length" />
        <Signal on={section.signals.structured} label="List or table" />
        <Signal on={section.signals.namedEntity} label="Named entity" />
        <Signal on={section.signals.attributeValue} label="Attribute and value" />
        <Signal on={section.signals.answersHeading} label="Answers heading" />
        {section.signals.queryMatch !== null ? <Signal on={section.signals.queryMatch} label="Query match" /> : null}
      </div>
      {section.queryCoverage !== null ? (
        <p className="mt-3 text-xs text-ink-faint">
          Query coverage: {section.queryCoverage} percent
          {section.missingQueryTerms.length > 0 ? `. Missing: ${section.missingQueryTerms.join(", ")}` : "."}
        </p>
      ) : null}
      {section.preview ? <p className="mt-4 text-pretty text-sm leading-relaxed text-ink-soft">{section.preview}</p> : null}
      {section.fixes.length > 0 ? (
        <ul className="mt-4 space-y-2 text-sm leading-relaxed text-ink">
          {section.fixes.map((fix) => (
            <li key={fix}>{fix}</li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}

function ExtractResults({
  report,
  share,
  columnTitle,
  columnHref,
}: {
  report: ExtractionReport;
  share: string;
  columnTitle: string;
  columnHref: string;
}) {
  const [view, setView] = useState<View>("passages");
  const [filter, setFilter] = useState<Filter>("all");
  const brief = extractionToBrief(report, { columnTitle, columnHref, toolUrl: share });
  const copyMarkdown = useCopy(report.cleanMarkdown);
  const copyBrief = useCopy(brief);
  const copyShare = useCopy(share);
  const ratio = `${Math.round(report.diagnostics.contentToHtmlRatio * 100)}%`;
  const visible = report.sections.filter((section) => {
    if (filter === "ready") return section.verdict === "Citation-Ready";
    if (filter === "work") return section.verdict !== "Citation-Ready";
    return true;
  });

  function downloadJson() {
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
    link.download = `ai-bot-view-${host}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(href);
  }

  return (
    <div className="mt-8 space-y-5" aria-live="polite">
      <section className="rounded-2xl border border-line bg-paper-raised p-5 sm:p-6">
        <p className="eyebrow">Bot-view summary</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Stat label="Passage readiness" value={`${report.passageReadinessScore}/100`} />
          <Stat label="SSR words" value={String(report.diagnostics.wordCount)} />
          <Stat label="Estimated tokens" value={String(report.diagnostics.estimatedTokens)} />
          <Stat label="Content to HTML" value={ratio} />
          <div>
            <p className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-ink-faint">JS shell risk</p>
            <p className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold uppercase tracking-wider ${riskClass[report.diagnostics.jsDependencyRisk]}`}>
              {report.diagnostics.jsDependencyRisk}
            </p>
          </div>
        </div>
        <p className="mt-4 text-pretty text-sm leading-relaxed text-ink-soft">{report.diagnostics.jsDependencyNote}</p>
        <p className="mt-2 text-sm text-ink-soft">Detected page type: {report.pageType.label}.</p>
        <p className="mt-2 text-xs text-ink-faint">
          {report.citationReadyCount} citation-ready, {report.needsTighteningCount} need tightening, {report.lowCitabilityCount} low citability.
          Content root: {report.diagnostics.contentRoot}. Passages are capped at 180 words.
        </p>
        {report.queryMatch ? <p className="mt-2 text-sm leading-relaxed text-ink">{report.queryMatch.note}</p> : null}
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">{report.citationCheck.note}</p>
        <p className="mt-2 text-xs leading-relaxed text-ink-faint">{report.validationNote}</p>
        {report.topFixes.length > 0 ? (
          <ol className="mt-4 space-y-2 text-sm leading-relaxed text-ink">
            {report.topFixes.map((fix, index) => (
              <li key={fix}>
                {index + 1}. {fix}
              </li>
            ))}
          </ol>
        ) : null}
        <div className="mt-5 flex flex-wrap gap-2">
          <ActionButton onClick={copyMarkdown.onCopy} copied={copyMarkdown.label}>
            Copy Clean Markdown
          </ActionButton>
          <ActionButton onClick={copyBrief.onCopy} copied={copyBrief.label}>
            Copy Passage Audit Brief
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

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Result view">
        <button type="button" role="tab" aria-selected={view === "passages"} onClick={() => setView("passages")} className={chip(view === "passages")}>
          Passage citability breakdown
        </button>
        <button type="button" role="tab" aria-selected={view === "markdown"} onClick={() => setView("markdown")} className={chip(view === "markdown")}>
          Raw AI bot markdown
        </button>
      </div>

      {view === "passages" ? (
        <div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setFilter("all")} className={chip(filter === "all")}>All</button>
            <button type="button" onClick={() => setFilter("work")} className={chip(filter === "work")}>Needs work</button>
            <button type="button" onClick={() => setFilter("ready")} className={chip(filter === "ready")}>Citation-ready</button>
          </div>
          <div className="mt-4 space-y-4">
            {visible.length === 0 ? <p className="text-sm text-ink-soft">No sections match this filter.</p> : visible.map((section) => <SectionCard key={section.id} section={section} />)}
          </div>
        </div>
      ) : (
        <section className="rounded-2xl border border-line bg-paper-raised p-5 sm:p-6">
          <p className="text-xs text-ink-faint">
            {report.cleanMarkdown.split("\n").length} lines, {report.diagnostics.wordCount} words, {report.diagnostics.estimatedTokens} estimated tokens, {report.diagnostics.cleanMarkdownChars.toLocaleString("en-US")} characters.
          </p>
          <pre className="mt-4 max-h-[36rem] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-line bg-paper p-4 font-mono text-xs leading-relaxed text-ink">
            {report.cleanMarkdown || "No readable text was extracted."}
          </pre>
        </section>
      )}
    </div>
  );
}

function chip(selected: boolean): string {
  return `rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors duration-300 ${selected ? "border-ink bg-ink text-paper" : "border-line-strong text-ink-soft hover:border-accent hover:text-accent"}`;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-ink-faint">{label}</p>
      <p className="mt-1 font-display text-3xl font-light tracking-tight text-ink">{value}</p>
    </div>
  );
}

export function AiExtractTool({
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
  const [urlInput, setUrlInput] = useState("");
  const [queryInput, setQueryInput] = useState("");
  const [answerInput, setAnswerInput] = useState("");
  const [report, setReport] = useState<ExtractionReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function run(raw: string, external?: AbortSignal, query = queryInput, answer = answerInput) {
    const value = raw.trim();
    if (!value) {
      setError("Enter a URL to grade.");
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
      const response = await fetch("/api/ai-extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: value, query: query.trim(), citationAnswer: answer.trim() }),
        signal: timeout.signal,
      });
      const data = (await response.json().catch(() => null)) as ExtractionReport | { ok: false; error: string } | null;
      if (id !== activeRequest) return;
      if (!data || data.ok !== true) {
        setReport(null);
        setError(data && data.ok === false ? data.error : "The extraction did not return a report. Try again.");
        return;
      }
      setReport(data);
      setUrlInput(data.normalizedUrl);
      window.history.replaceState(null, "", shareQuery(pagePath, includeModeParam, data.normalizedUrl, query));
    } catch (caught) {
      if (id !== activeRequest) return;
      if (external?.aborted) return;
      const aborted = caught instanceof DOMException && caught.name === "AbortError";
      setError(aborted ? "The extraction took too long. Try again." : "The extraction request failed. Try again.");
    } finally {
      window.clearTimeout(timer);
      if (id === activeRequest) setLoading(false);
    }
  }

  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initial = params.get("url");
    const initialQuery = params.get("q") ?? params.get("query") ?? "";
    if (!initial) return;
    const controller = new AbortController();
    setUrlInput(initial);
    setQueryInput(initialQuery);
    void runRef.current(initial, controller.signal, initialQuery, "");
    return () => controller.abort();
  }, []);

  const share = report
    ? `${typeof window === "undefined" ? "" : window.location.origin}${shareQuery(pagePath, includeModeParam, report.normalizedUrl, queryInput)}`
    : pagePath;

  return (
    <div>
      <h2 className="font-display text-3xl font-light tracking-tight text-ink sm:text-4xl">AI Bot View & Passage Grader</h2>
      <p className="mt-3 max-w-2xl text-pretty leading-relaxed text-ink-soft">
        See the non-JavaScript text an AI bot fetches, then grade each section for whether it is ready to cite. No login.
      </p>
      <form
        className="mt-5"
        onSubmit={(event) => {
          event.preventDefault();
          void run(urlInput);
        }}
      >
        <label htmlFor="extract-url" className="text-sm font-medium text-ink">
          URL to grade
        </label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            id="extract-url"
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
            {loading ? "Reading..." : "Show bot view"}
          </button>
        </div>
        <label htmlFor="extract-query" className="mt-4 block text-sm font-medium text-ink">
          Optional query
        </label>
        <input
          id="extract-query"
          name="q"
          type="text"
          placeholder="What question should a passage answer?"
          value={queryInput}
          onChange={(event) => setQueryInput(event.target.value)}
          className="mt-2 w-full rounded-full border border-line-strong bg-paper-raised px-4 py-3 text-base text-ink outline-none placeholder:text-ink-faint"
        />
        <label htmlFor="extract-answer" className="mt-4 block text-sm font-medium text-ink">
          Optional AI answer to check
        </label>
        <textarea
          id="extract-answer"
          name="answer"
          rows={4}
          placeholder="Paste an AI search answer to see whether this URL or a passage appears in it."
          value={answerInput}
          onChange={(event) => setAnswerInput(event.target.value)}
          className="mt-2 w-full rounded-2xl border border-line-strong bg-paper-raised px-4 py-3 text-base text-ink outline-none placeholder:text-ink-faint"
        />
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-ink-faint">Examples</span>
        {PRESETS.map((preset) => (
          <button
            key={preset.url}
            type="button"
            disabled={loading}
            onClick={() => {
              setUrlInput(preset.url);
              void run(preset.url);
            }}
            className="rounded-full border border-line-strong bg-paper px-3 py-1.5 text-xs font-semibold text-ink-soft transition-colors duration-300 hover:border-accent hover:text-accent disabled:opacity-60"
          >
            {preset.label}
          </button>
        ))}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-ink-faint">
        The fetch uses SnketDesaiAIAudit/1.0 and a 7 second timeout. JavaScript is not executed. Reports are not stored.
      </p>
      {loading ? (
        <p className="mt-4 text-sm text-ink-soft" role="status">
          Reading the server HTML and grading each section. This usually takes a few seconds.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-4 rounded-xl border border-accent/40 bg-[var(--accent-tint)] px-4 py-3 text-sm text-ink">
          {error}
        </p>
      ) : null}
      {report ? <ExtractResults report={report} share={share} columnTitle={columnTitle} columnHref={columnHref} /> : null}
    </div>
  );
}

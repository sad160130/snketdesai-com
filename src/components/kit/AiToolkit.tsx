"use client";

import { useEffect, useState } from "react";
import { AiAuditTool } from "@/components/kit/AiAuditTool";
import { AiCompareTool } from "@/components/kit/AiCompareTool";
import { AiExtractTool } from "@/components/kit/AiExtractTool";

type Mode = "audit" | "compare" | "extract";

function resolveMode(fallback: Mode): Mode {
  const params = new URLSearchParams(window.location.search);
  const requested = params.get("mode");
  if (requested === "audit" || requested === "compare" || requested === "extract") return requested;
  if (params.get("competitor") || params.get("competitorUrl")) return "compare";
  return fallback;
}

export function AiToolkit({
  initialMode,
  pagePath,
  includeModeParam,
  email,
  columnTitle,
  columnHref,
  toolUrl,
}: {
  initialMode: Mode;
  pagePath: string;
  includeModeParam: boolean;
  email: string;
  columnTitle: string;
  columnHref: string;
  toolUrl: string;
}) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setMode(resolveMode(initialMode));
    setReady(true);
  }, [initialMode]);

  function selectMode(next: Mode) {
    const params = new URLSearchParams(window.location.search);
    const url = params.get("url");
    const competitor = params.get("competitor") ?? params.get("competitorUrl");
    const nextParams = new URLSearchParams();
    if (next === "compare") {
      if (includeModeParam) nextParams.set("mode", "compare");
      if (url) nextParams.set("url", url);
      if (competitor) nextParams.set("competitor", competitor);
    } else if (next === "extract") {
      if (includeModeParam) nextParams.set("mode", "extract");
      if (url) nextParams.set("url", url);
    } else if (url) {
      nextParams.set("url", url);
    }
    const query = nextParams.toString();
    window.history.replaceState(null, "", query ? `${pagePath}?${query}` : pagePath);
    setMode(next);
  }

  const tabClass = (selected: boolean) =>
    `rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors duration-300 ${
      selected ? "bg-ink text-paper" : "text-ink-soft hover:text-ink"
    }`;

  return (
    <section id="audit" aria-label="AI tools" className="scroll-mt-32">
      <div role="tablist" aria-label="Choose a tool" className="grid gap-1 rounded-2xl border border-line bg-paper-raised p-1 lg:grid-cols-3">
        <button
          type="button"
          role="tab"
          id="tab-audit"
          aria-selected={mode === "audit"}
          aria-controls="panel-audit"
          className={tabClass(mode === "audit")}
          onClick={() => selectMode("audit")}
        >
          AI Crawler & Citability Checker
        </button>
        <button
          type="button"
          role="tab"
          id="tab-compare"
          aria-selected={mode === "compare"}
          aria-controls="panel-compare"
          className={tabClass(mode === "compare")}
          onClick={() => selectMode("compare")}
        >
          Competitor Citability Diff
        </button>
        <button
          type="button"
          role="tab"
          id="tab-extract"
          aria-selected={mode === "extract"}
          aria-controls="panel-extract"
          className={tabClass(mode === "extract")}
          onClick={() => selectMode("extract")}
        >
          AI Bot View & Passage Grader
        </button>
      </div>

      {ready && mode === "audit" ? (
        <div role="tabpanel" id="panel-audit" aria-labelledby="tab-audit" className="mt-8">
          <AiAuditTool
            embedded
            email={email}
            columnTitle={columnTitle}
            columnHref={columnHref}
            toolUrl={toolUrl}
            pagePath={pagePath}
          />
        </div>
      ) : null}

      {ready && mode === "compare" ? (
        <div role="tabpanel" id="panel-compare" aria-labelledby="tab-compare" className="mt-8">
          <AiCompareTool
            pagePath={pagePath}
            includeModeParam={includeModeParam}
            columnTitle={columnTitle}
            columnHref={columnHref}
          />
        </div>
      ) : null}

      {ready && mode === "extract" ? (
        <div role="tabpanel" id="panel-extract" aria-labelledby="tab-extract" className="mt-8">
          <AiExtractTool
            pagePath={pagePath}
            includeModeParam={includeModeParam}
            columnTitle={columnTitle}
            columnHref={columnHref}
          />
        </div>
      ) : null}
    </section>
  );
}

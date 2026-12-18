"use client";

import { useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { aiTrafficDashboard } from "@/config/ai-search-kit";

const pages = [
  {
    id: "page-1",
    tab: "Page 1",
    title: "Page 1. AI Traffic & Conversion Value",
    body: "GA4 Data Control. Track AI referral traffic and the conversion value it produces.",
    image: "/images/dashboard/page-1-ai-traffic.png",
    alt: "Looker Studio report Page 1: AI Traffic and Conversion Value",
  },
  {
    id: "page-2",
    tab: "Page 2",
    title: "Page 2. AIO & Zero-Click CTR Decay",
    body: "Search Console Data Control. Measure AI Overview and zero-click CTR decay.",
    image: "/images/dashboard/page-2-aio-ctr-decay.png",
    alt: "Looker Studio report Page 2: AIO and Zero-Click CTR Decay",
  },
  {
    id: "page-3",
    tab: "Page 3",
    title: "Page 3. Query Fan-Out & Prompt-Length Intelligence",
    body: "See query fan-out and prompt-length patterns behind AI search demand.",
    image: "/images/dashboard/page-3-query-fanout.png",
    alt: "Looker Studio report Page 3: Query Fan-Out and Prompt-Length Intelligence",
  },
  {
    id: "page-4",
    tab: "Page 4",
    title: "Page 4. Page Opportunity & Quick-Win Action Matrix",
    body: "Rank pages by opportunity and surface quick-win actions.",
    image: "/images/dashboard/page-4-page-opportunity.png",
    alt: "Looker Studio report Page 4: Page Opportunity and Quick-Win Action Matrix",
  },
] as const;

const steps = [
  "Click Open Live Interactive Dashboard in Looker Studio to open the full 4-page interactive report.",
  "On Page 1, use the GA4 Data Control to pick your own GA4 property.",
  "On Page 2, use the Search Console Data Control to pick your own Search Console property.",
  "The dashboard runs on Viewer's credentials, so your GA4 and Search Console data stays private to you.",
  "Want your own editable copy? Open the three-dot menu in Looker Studio on desktop and click Make a copy.",
];

const liveCtaClass =
  "inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-5 py-3.5 text-base font-semibold text-paper transition-colors duration-300 hover:bg-accent sm:w-auto";

function LiveDashboardLink({ compact = false }: { compact?: boolean }) {
  return (
    <a
      href={aiTrafficDashboard.templateUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={
        compact
          ? "inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-paper transition-colors duration-300 hover:bg-accent sm:w-auto"
          : liveCtaClass
      }
    >
      Open Live Interactive Dashboard in Looker Studio
      <span className="sr-only"> (opens in a new tab)</span>
      <ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0" />
    </a>
  );
}

export function AiDashboardTool() {
  const [pageIndex, setPageIndex] = useState(0);
  const page = pages[pageIndex];
  const lastIndex = pages.length - 1;

  function goTo(next: number) {
    setPageIndex(Math.min(lastIndex, Math.max(0, next)));
  }

  return (
    <div>
      <h2 className="font-display text-3xl font-light tracking-tight text-ink sm:text-4xl">
        AI Search & Organic Opportunity Dashboard
      </h2>
      <p className="mt-3 max-w-2xl text-pretty leading-relaxed text-ink-soft">
        Snket Desai&rsquo;s free 4-page Looker Studio dashboard. It runs on Viewer&rsquo;s credentials so every
        user&rsquo;s GA4 and Search Console data stays private to them.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {pages.map((item) => (
          <article key={item.title} className="rounded-2xl border border-line bg-paper-raised p-5">
            <h3 className="font-display text-xl font-medium tracking-tight text-ink">{item.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">{item.body}</p>
          </article>
        ))}
      </div>

      <div className="mt-6 rounded-2xl border border-line bg-paper-raised p-6 sm:p-8">
        <LiveDashboardLink />
        <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink-soft">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="mt-4 text-sm leading-relaxed text-ink-soft">
          Clicking Open Live Interactive Dashboard in Looker Studio opens the full 4-page interactive report
          directly in Looker Studio, where you can switch GA4 and Search Console properties privately on
          Viewer&rsquo;s credentials with zero third-party cookie issues. No login to snketdesai.com is required.
        </p>
      </div>

      <section className="mt-6" aria-labelledby="report-preview-title">
        <div className="mb-4">
          <LiveDashboardLink />
        </div>

        <div className="overflow-hidden rounded-2xl border border-line bg-paper-raised shadow-sm">
          <div className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div>
              <p id="report-preview-title" className="font-display text-lg font-medium tracking-tight text-ink">
                4-Page Live Report Preview
              </p>
              <p className="mt-1 text-sm text-ink-soft">
                Browse all four report pages here, then open the live dashboard to connect your own data.
              </p>
            </div>
            <LiveDashboardLink compact />
          </div>

          <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div role="tablist" aria-label="Report pages" className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-paper p-1 sm:grid-cols-4">
              {pages.map((item, index) => {
                const selected = index === pageIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    id={`report-tab-${item.id}`}
                    aria-selected={selected}
                    aria-controls="report-preview-panel"
                    className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors duration-300 ${
                      selected ? "bg-ink text-paper" : "text-ink-soft hover:text-ink"
                    }`}
                    onClick={() => goTo(index)}
                  >
                    {item.tab}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-3 py-2 text-sm font-semibold text-ink transition-colors duration-300 hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-40"
                onClick={() => goTo(pageIndex - 1)}
                disabled={pageIndex === 0}
              >
                <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                Previous
              </button>
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-3 py-2 text-sm font-semibold text-ink transition-colors duration-300 hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-40"
                onClick={() => goTo(pageIndex + 1)}
                disabled={pageIndex === lastIndex}
              >
                Next
                <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            role="tabpanel"
            id="report-preview-panel"
            aria-labelledby={`report-tab-${page.id}`}
            className="px-4 py-5 sm:px-5"
          >
            <h3 className="font-display text-2xl font-medium tracking-tight text-ink">{page.title}</h3>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-soft">{page.body}</p>
            <a
              href={aiTrafficDashboard.templateUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 block overflow-hidden rounded-xl border border-line bg-white shadow-md"
            >
              {/* Native img keeps the verified report screenshots crisp at full width. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={page.image}
                alt={page.alt}
                width={1920}
                height={1072}
                className="h-auto w-full"
              />
              <span className="sr-only">Open the live interactive dashboard in Looker Studio</span>
            </a>
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">
              This preview uses the actual report screenshots, so it works on every phone and browser with no
              cookies and no login wall.{" "}
              <a
                href={aiTrafficDashboard.templateUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-ink underline decoration-line-strong decoration-1 underline-offset-4 transition-colors duration-300 hover:text-accent hover:decoration-accent"
              >
                Open this page live in Looker Studio
              </a>
              .
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

import { ArrowUpRight } from "lucide-react";
import { aiTrafficDashboard } from "@/config/ai-search-kit";

const steps = [
  "Open the Looker Studio dashboard (or use the embedded view right below).",
  "Click the Google Analytics dropdown at the top of Page 1 to pick your own GA4 property in one click.",
  "Want your own editable copy? Open the three-dot menu in Looker Studio on desktop and click Make a copy.",
];

export function AiDashboardTool() {
  return (
    <div>
      <h2 className="font-display text-3xl font-light tracking-tight text-ink sm:text-4xl">AI Traffic Dashboard</h2>
      <p className="mt-3 max-w-2xl text-pretty leading-relaxed text-ink-soft">
        Snket Desai&rsquo;s free 2-page Looker Studio template. Page 1 tracks GA4 AI referrals. Page 2 tracks Google
        Search Console AI Overview and zero-click impact.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <article className="rounded-2xl border border-line bg-paper-raised p-5">
          <h3 className="font-display text-xl font-medium tracking-tight text-ink">Page 1. GA4 AI referrals</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            Sessions from ChatGPT, Perplexity, Claude, Gemini, Copilot, and Grok, with engagement rate, key events,
            trends, and top AI landing pages.
          </p>
        </article>
        <article className="rounded-2xl border border-line bg-paper-raised p-5">
          <h3 className="font-display text-xl font-medium tracking-tight text-ink">Page 2. AI Overviews</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            Google Search Console AI Overview and zero-click impact: impressions vs CTR trend, high-impression low-CTR
            queries, and top landing pages.
          </p>
        </article>
      </div>

      <div className="mt-6 rounded-2xl border border-line bg-paper-raised p-6 sm:p-8">
        <a
          href={aiTrafficDashboard.templateUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-5 py-3.5 text-base font-semibold text-paper transition-colors duration-300 hover:bg-accent sm:w-auto"
        >
          Connect Your Own GA4 & GSC Data
          <span className="sr-only"> (opens in a new tab)</span>
          <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
        </a>
        <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink-soft">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="mt-4 text-sm leading-relaxed text-ink-soft">
          No third-party OAuth access or login to snketdesai.com required.
        </p>
      </div>

      <div className="mt-6 overflow-hidden rounded-xl">
        <iframe
          src={aiTrafficDashboard.embedUrl}
          title="AI Search Traffic Dashboard: GA4 + GSC"
          className="w-full h-[820px] rounded-xl border border-slate-200 bg-white"
          allowFullScreen
          sandbox="allow-storage-access-by-user-activation allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        />
      </div>
    </div>
  );
}

import { ArrowUpRight } from "lucide-react";
import { aiTrafficDashboard } from "@/config/ai-search-kit";

const pages = [
  {
    title: "Page 1. AI Traffic & Conversion Value",
    body: "GA4 Data Control. Track AI referral traffic and the conversion value it produces.",
  },
  {
    title: "Page 2. AIO & Zero-Click CTR Decay",
    body: "Search Console Data Control. Measure AI Overview and zero-click CTR decay.",
  },
  {
    title: "Page 3. Query Fan-Out & Prompt-Length Intelligence",
    body: "See query fan-out and prompt-length patterns behind AI search demand.",
  },
  {
    title: "Page 4. Page Opportunity & Quick-Win Action Matrix",
    body: "Rank pages by opportunity and surface quick-win actions.",
  },
];

const steps = [
  "Open the Looker Studio dashboard, or use the embedded view right below.",
  "On Page 1, use the GA4 Data Control to pick your own GA4 property.",
  "On Page 2, use the Search Console Data Control to pick your own Search Console property.",
  "The dashboard runs on Viewer's credentials, so your GA4 and Search Console data stays private to you.",
  "Want your own editable copy? Open the three-dot menu in Looker Studio on desktop and click Make a copy.",
];

export function AiDashboardTool() {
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
        {pages.map((page) => (
          <article key={page.title} className="rounded-2xl border border-line bg-paper-raised p-5">
            <h3 className="font-display text-xl font-medium tracking-tight text-ink">{page.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">{page.body}</p>
          </article>
        ))}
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
          Sign in with Google in the embedded report so the Data Controls can use your credentials. No third-party
          OAuth access or login to snketdesai.com required.
        </p>
      </div>

      <div className="mt-6 overflow-hidden rounded-xl">
        <iframe
          src={aiTrafficDashboard.embedUrl}
          title="AI Search & Organic Opportunity Dashboard"
          className="w-full h-[820px] rounded-xl border border-slate-200 bg-white"
          allowFullScreen
          sandbox="allow-storage-access-by-user-activation allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        />
      </div>
    </div>
  );
}

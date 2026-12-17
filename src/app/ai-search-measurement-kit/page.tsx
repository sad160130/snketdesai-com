import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ScrollReveal } from "@/components/ScrollReveal";
import { AiAuditTool } from "@/components/kit/AiAuditTool";
import { CopyButton } from "@/components/kit/CopyButton";
import { RegexBlock } from "@/components/kit/RegexBlock";
import { ScorecardDownloads } from "@/components/kit/ScorecardDownloads";
import { site } from "@/config/site";
import {
  combinedPattern,
  ga4HelpLinks,
  googleExamplePattern,
  kitCanonical,
  kitDescription,
  kitTitle,
  mediaPostColumns,
  perAssistantPatterns,
  shouldMatch,
  shouldNotMatch,
  sourcePatterns,
} from "@/config/ai-search-kit";

const pageTitle = `${kitTitle} | ${site.name}`;

export const metadata: Metadata = {
  title: { absolute: pageTitle },
  description: kitDescription,
  authors: [{ name: site.name, url: site.url }],
  creator: site.name,
  alternates: {
    canonical: kitCanonical,
  },
  openGraph: {
    type: "article",
    url: kitCanonical,
    siteName: site.name,
    title: pageTitle,
    description: kitDescription,
    locale: "en_US",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "AI Search Measurement Kit by Snket Desai",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: pageTitle,
    description: kitDescription,
    creator: "@DesaiSnket1669",
    images: ["/og.png"],
  },
};

const textLink =
  "font-medium text-ink underline decoration-line-strong decoration-1 underline-offset-4 transition-colors duration-300 hover:text-accent hover:decoration-accent";

const nav = [
  { href: "#audit", label: "Live audit" },
  { href: "#overview", label: "Overview" },
  { href: "#ga4", label: "GA4 setup" },
  { href: "#patterns", label: "Source patterns" },
  { href: "#scorecard", label: "Scorecard" },
  { href: "#feedback", label: "Feedback" },
];

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={textLink}>
      {children}
    </a>
  );
}

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded-md bg-[var(--accent-tint)] px-1.5 py-0.5 font-mono text-[0.85em] text-ink">
      {children}
    </code>
  );
}

function Section({
  id,
  index,
  title,
  children,
}: {
  id: string;
  index: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="mt-16 scroll-mt-32 border-t border-line pt-10 sm:mt-20"
    >
      <div className="flex items-baseline gap-4">
        <span className="eyebrow">{index}</span>
        <h2
          id={`${id}-title`}
          className="font-display text-3xl font-light tracking-tight text-ink sm:text-4xl"
        >
          {title}
        </h2>
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Subhead({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h3
      id={id}
      className="mt-12 scroll-mt-32 font-display text-2xl font-light tracking-tight text-ink"
    >
      {children}
    </h3>
  );
}

function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="mt-4 space-y-4 text-pretty text-base leading-relaxed text-ink-soft [&_strong]:font-semibold [&_strong]:text-ink">
      {children}
    </div>
  );
}

function DataTable({
  caption,
  headers,
  rows,
}: {
  caption: string;
  headers: string[];
  rows: ReactNode[][];
}) {
  return (
    <div className="mt-4 overflow-x-auto rounded-xl border border-line">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line bg-paper-raised">
            {headers.map((header) => (
              <th
                key={header}
                scope="col"
                className="px-4 py-3 font-semibold text-ink"
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-line">
              {row.map((cell, cellIndex) =>
                cellIndex === 0 ? (
                  <th
                    key={cellIndex}
                    scope="row"
                    className="px-4 py-3 align-top font-medium text-ink"
                  >
                    {cell}
                  </th>
                ) : (
                  <td
                    key={cellIndex}
                    className="px-4 py-3 align-top text-ink-soft"
                  >
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PatternCell({ pattern, label }: { pattern: string; label: string }) {
  return (
    <div className="mt-3 flex flex-col items-start gap-2">
      <code className="whitespace-pre-wrap break-all font-mono text-xs leading-relaxed text-ink">
        {pattern}
      </code>
      <CopyButton text={pattern} label={label} />
    </div>
  );
}

function KitJsonLd() {
  const data = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: kitTitle,
    description: kitDescription,
    url: kitCanonical,
    inLanguage: "en",
    isAccessibleForFree: true,
    license: "https://creativecommons.org/licenses/by/4.0/",
    author: {
      "@type": "Person",
      name: "Snket Desai",
      url: site.url,
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

export default function AiSearchMeasurementKitPage() {
  const year = new Date().getFullYear();
  const decemberFirst = mediaPostColumns[0];
  const decemberFourteenth = mediaPostColumns[1];

  return (
    <div className="mx-auto w-full max-w-3xl px-5 sm:px-6">
      <KitJsonLd />
      <ScrollReveal />
      <main id="main">
        <header className="flex items-center justify-between pt-7 sm:pt-9">
          <Link
            href="/"
            aria-label="Snket Desai, home"
            className="font-display text-lg tracking-tightest text-ink"
          >
            S<span className="text-accent">.</span>D
          </Link>
          <ThemeToggle />
        </header>

        <div className="pt-8 sm:pt-12" data-reveal>
          <p className="eyebrow mb-5">Free kit</p>
          <h1 className="text-balance font-display text-5xl font-light leading-[0.98] tracking-tightest text-ink sm:text-6xl">
            AI Search Measurement Kit
          </h1>
          <p className="mt-6 max-w-2xl text-pretty text-lg leading-relaxed text-ink-soft sm:text-xl">
            Check whether AI search bots can fetch a URL, and whether the HTML
            is worth citing. The GA4 guide and weekly scorecards sit below.
          </p>
          <p className="mt-6 text-base text-ink">
            Snket Desai, Director of SEO, Spot Easy
          </p>
          <p className="mt-2 text-sm text-ink-soft">
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              className={textLink}
            >
              CC BY 4.0
            </a>
          </p>
        </div>

        <nav
          aria-label="On this page"
          className="sticky top-0 z-20 -mx-5 mt-10 flex flex-wrap gap-x-5 gap-y-2 border-b border-line bg-paper px-5 py-3 text-sm sm:-mx-6 sm:px-6"
        >
          {nav.map((item) => (
            <a key={item.href} href={item.href} className={textLink}>
              {item.label}
            </a>
          ))}
        </nav>

        <div className="mt-10">
          <AiAuditTool
            email={site.email}
            columnTitle={decemberFourteenth.title}
            columnHref={decemberFourteenth.href}
            toolUrl={kitCanonical}
          />
        </div>

        <section
          id="guide"
          aria-labelledby="guide-title"
          className="mt-16 scroll-mt-32 border-t border-line pt-10 sm:mt-20"
        >
          <p className="eyebrow">Continue</p>
          <h2
            id="guide-title"
            className="mt-3 text-balance font-display text-3xl font-light tracking-tight text-ink sm:text-4xl"
          >
            Full GA4 AI Referral Setup Guide & Weekly Scorecard Templates
          </h2>
          <p className="mt-4 max-w-2xl text-pretty leading-relaxed text-ink-soft">
            The checker above is the fetch-versus-cite view for one URL. The
            guide below is how to measure the AI referrals that arrive in GA4,
            and how to report them each week.
          </p>
          <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <a href="#downloads" className={textLink}>
              Scorecard downloads
            </a>
            <a href="#ga4" className={textLink}>
              GA4 setup
            </a>
            <a href="#patterns" className={textLink}>
              Source patterns
            </a>
            <a href="#scorecard" className={textLink}>
              Weekly scorecard
            </a>
          </p>
        </section>

        <section
          id="downloads"
          aria-labelledby="downloads-title"
          className="mt-10 scroll-mt-32"
        >
          <h2
            id="downloads-title"
            className="font-display text-2xl font-light tracking-tight text-ink sm:text-3xl"
          >
            Download the scorecard
          </h2>
          <p className="mt-3 max-w-2xl text-pretty leading-relaxed text-ink-soft">
            Two CSV templates for the weekly SEO and AI search scorecard. In
            Google Sheets, use File, then Import, then Upload. Excel opens
            them directly.
          </p>
          <div className="mt-6">
            <ScorecardDownloads instance="top" />
          </div>
        </section>

        <Section id="overview" index="01" title="Overview and quick start">
          <Prose>
            <p>
              The kit follows three habits from{" "}
              <Ext href={decemberFirst.href}>{decemberFirst.title}</Ext>
              {` (${decemberFirst.publication}, ${decemberFirst.date}):`}
            </p>
            <ol className="list-decimal space-y-2 pl-5 marker:text-ink">
              <li>
                Define which sources count as AI referrals, and defend that
                boundary.
              </li>
              <li>
                Report the AI channel in the same weekly scorecard as
                traditional search.
              </li>
              <li>
                Keep measured traffic and modeled estimates separate, and label
                each.
              </li>
            </ol>
            <p>
              It also includes a simple check from{" "}
              <Ext href={decemberFourteenth.href}>
                {decemberFourteenth.title}
              </Ext>
              {` (${decemberFourteenth.publication}, ${decemberFourteenth.date}): compare the raw HTML a server sends first with the text a browser shows, because a fetch is not a citation.`}
            </p>
          </Prose>

          <Subhead id="quick-start">Quick start</Subhead>
          <Prose>
            <ol className="list-decimal space-y-2 pl-5 marker:text-ink">
              <li>
                Read the <a href="#ga4" className={textLink}>GA4 guide</a> and
                create the custom channel group.
              </li>
              <li>
                Import a scorecard CSV into Google Sheets. The files are{" "}
                <a href="#downloads" className={textLink}>above</a>, and again
                in the <a href="#scorecard" className={textLink}>scorecard section</a>.
              </li>
              <li>
                Each week, export the AI referral numbers from GA4 and fill in
                one week.
              </li>
              <li>
                Write down your source definition and keep it with the
                scorecard.
              </li>
            </ol>
          </Prose>

          <Subhead id="boundaries">What this kit does not include</Subhead>
          <Prose>
            <ul className="list-disc space-y-2 pl-5 marker:text-accent">
              <li>No client data, no employer data, and no research dataset.</li>
              <li>
                No modeled visibility scores. The scorecard only has a
                separate, labeled place for them.
              </li>
              <li>
                No claim that AI referrals are the whole of AI discovery.
                Visits that start in an AI answer and arrive later through
                search or direct are not counted.
              </li>
            </ul>
          </Prose>

          <Subhead id="related-writing">Related writing</Subhead>
          <Prose>
            <ul className="list-disc space-y-3 pl-5 marker:text-accent">
              {mediaPostColumns.map((column) => (
                <li key={column.href}>
                  <Ext href={column.href}>{column.title}</Ext>
                  {", "}
                  {column.publication}, {column.date}
                </li>
              ))}
            </ul>
          </Prose>
        </Section>

        <Section
          id="ga4"
          index="02"
          title="Measuring AI referrals in GA4"
        >
          <Prose>
            <p>
              ChatGPT, Perplexity, Gemini, Copilot, and Claude. The steps below
              follow the same approach as the December 1 and December 14
              columns: define which sources count as AI referrals, report them
              in the same weekly view as search, and keep measured numbers
              separate from modeled estimates.
            </p>
            <p>
              GA4 menu paths and definitions were checked against Google
              Analytics Help on December 16, 2026. If a label in your property
              differs, follow the help page.
            </p>
            <ul className="list-disc space-y-2 pl-5 marker:text-accent">
              {ga4HelpLinks.map((link) => (
                <li key={link.href}>
                  <Ext href={link.href}>{link.label}</Ext>
                </li>
              ))}
            </ul>
          </Prose>

          <Subhead id="measures">1. What this measures, and what it does not</Subhead>
          <Prose>
            <ul className="list-disc space-y-2 pl-5 marker:text-accent">
              <li>
                It measures visits that arrive with a referrer or source GA4
                can identify as an AI assistant. These are measured visits.
              </li>
              <li>
                It does not measure people who saw your brand in an AI answer
                and came later through search, direct visits, or another route.
                Those visits do not carry an AI referrer.
              </li>
              <li>
                Visits from apps, or from assistants that strip the referrer,
                can arrive as Direct. So the AI referral count is a floor, not
                the whole picture.
              </li>
              <li>
                Google&rsquo;s AI Overviews and AI Mode are not AI referrals in
                GA4. Google counts them inside Organic Search.
              </li>
              <li>
                Modeled &ldquo;AI visibility&rdquo; scores from tools are
                estimates. Keep them in a separate, labeled column. Never add
                them to measured referrals.
              </li>
            </ul>
          </Prose>

          <Subhead id="native-channel">2. Start with what GA4 already does</Subhead>
          <Prose>
            <p>
              GA4&rsquo;s default channel group includes a channel named{" "}
              <strong>AI Assistant</strong>. Google defines it as: the medium
              exactly matches &ldquo;ai-assistant&rdquo;.
            </p>
            <p>To see it:</p>
            <ol className="list-decimal space-y-2 pl-5 marker:text-ink">
              <li>
                Open <strong>Reports</strong>, then <strong>Acquisition</strong>
                , then <strong>Traffic acquisition</strong>.
              </li>
              <li>
                Set the primary dimension to{" "}
                <strong>Session default channel group</strong>.
              </li>
              <li>
                Look for the row <strong>AI Assistant</strong>.
              </li>
              <li>
                Add <strong>Session source / medium</strong> as a secondary
                dimension to see which sources GA4 placed there.
              </li>
            </ol>
            <p>
              Use this as a baseline. The custom channel group in the next
              section lets you name each assistant, add a source GA4 has not
              classified, and keep your own written definition.
            </p>
          </Prose>

          <Subhead id="custom-channel">3. Create the custom channel group</Subhead>
          <Prose>
            <p>
              You need the Editor role or above on the property. A standard
              property can have 2 custom channel groups in addition to the
              default group, with up to 50 channels in each.
            </p>
            <ol className="list-decimal space-y-3 pl-5 marker:text-ink">
              <li>
                In <strong>Admin</strong>, under <strong>Data display</strong>,
                click <strong>Channel groups</strong>.
              </li>
              <li>
                Click <strong>Create new channel group</strong>. GA4 starts
                from a copy of an existing group.
              </li>
              <li>
                Name the group, for example &ldquo;Channels with AI
                referrals&rdquo;.
              </li>
              <li>
                Click <strong>Add new channel</strong>. Name it &ldquo;AI
                referrals (named sources)&rdquo;.
              </li>
              <li>
                <p>
                  Click <strong>+ Add condition group</strong>. Choose{" "}
                  <strong>Source</strong>, then <strong>matches regex</strong>,
                  and paste:
                </p>
                <RegexBlock
                  pattern={combinedPattern}
                  label="Combined source regex"
                  copyLabel="Copy combined regex"
                />
              </li>
              <li id="optional-or" className="scroll-mt-32">
                <p>
                  <span className="mr-2 inline-flex items-center rounded-full border border-accent/40 bg-[var(--accent-tint)] px-2 py-0.5 align-middle text-[0.65rem] font-semibold uppercase tracking-wider text-accent">
                    Optional
                  </span>
                  <strong>OR condition</strong>, if you want to include
                  GA4&rsquo;s native AI Assistant classification.
                </p>
                <p className="mt-2">
                  Add a second condition, joined with <strong>OR</strong>:{" "}
                  <strong>Medium</strong> exactly matches{" "}
                  <Code>ai-assistant</Code>. This adds visits GA4 itself
                  classified as AI Assistant, even when the source name is not
                  in the list above.
                </p>
                <p className="mt-2">
                  With this condition, the channel also counts sources GA4
                  treats as AI assistants but that you have not listed. Without
                  it, the channel counts only your named sources. Either choice
                  is defensible if you write it down.
                </p>
              </li>
              <li>
                Click <strong>Save channel</strong>.
              </li>
              <li>
                Optional: add one channel per assistant with the patterns in{" "}
                <a href="#per-assistant" className={textLink}>
                  one channel per assistant
                </a>
                .
              </li>
              <li>
                Click <strong>Reorder</strong> and drag the AI channel, or
                channels, above <strong>Referral</strong> and above{" "}
                <strong>Organic Search</strong>. Click <strong>Apply</strong>.
                Traffic goes to the first channel it matches, so the order
                matters.
              </li>
              <li>
                Click <strong>Save group</strong>.
              </li>
            </ol>
            <p>
              Custom channel groups apply retroactively, so earlier data is
              regrouped too.
            </p>
          </Prose>

          <Subhead id="why-pattern">4. Why the pattern is written this way</Subhead>
          <Prose>
            <p>
              GA4 regex is a full match by default, and channel definitions are
              not case sensitive. The pattern above matches whole source names
              only. Google&rsquo;s help page example for AI assistants uses
              loose alternatives such as <Code>.*ai</Code> and{" "}
              <Code>.*gpt.*</Code>, which can match unrelated sources. See the{" "}
              <a href="#comparison" className={textLink}>
                comparison
              </a>{" "}
              and the <a href="#test-list" className={textLink}>test list</a>.
            </p>
          </Prose>

          <Subhead id="exploration">5. Build the exploration</Subhead>
          <Prose>
            <ol className="list-decimal space-y-2 pl-5 marker:text-ink">
              <li>
                Click <strong>Explore</strong> in the left navigation, then
                start a blank or free-form exploration.
              </li>
              <li>
                In <strong>Variables</strong>, add these dimensions:{" "}
                <strong>Session custom channel group</strong> for your new
                group (custom channel groups appear as dimensions named after
                the group), <strong>Session source / medium</strong>,{" "}
                <strong>Page referrer</strong>,{" "}
                <strong>Landing page + query string</strong>, and{" "}
                <strong>Week</strong>. If the dimension name looks different,
                it should still match the group name you saved.
              </li>
              <li>
                Add these metrics: <strong>Sessions</strong>,{" "}
                <strong>Engaged sessions</strong>,{" "}
                <strong>Engagement rate</strong>, <strong>Key events</strong>,
                and <strong>Total revenue</strong> if revenue is tracked.
              </li>
              <li>
                Drag <strong>Week</strong> to Rows, your AI channel dimension
                to Columns, and <strong>Sessions</strong> and{" "}
                <strong>Key events</strong> to Values. This gives the weekly AI
                referral trend.
              </li>
              <li>
                Add a second tab with{" "}
                <strong>Landing page + query string</strong> in Rows, filtered
                to the AI channel, to see which pages AI referrals land on.
              </li>
              <li>
                Add a third tab with <strong>Session source / medium</strong>{" "}
                in Rows and filter <strong>Session source</strong> with
                &ldquo;matches regex&rdquo; using the combined pattern, to
                check each source.
              </li>
              <li>
                Set the date range to the last 8 to 12 weeks, or to the period
                your scorecard covers.
              </li>
              <li>
                Export each tab (download icon) as CSV or Google Sheets for
                the weekly scorecard.
              </li>
            </ol>
          </Prose>

          <Subhead id="page-referrer">6. Check Page referrer for missed sources</Subhead>
          <Prose>
            <p>
              Some assistants may send a referrer that GA4 records as a source
              outside your list. In an exploration, put{" "}
              <strong>Page referrer</strong> in Rows, filter to sessions whose
              source is not in your list, and look for assistant domains.
              Record any new source with the date you first saw it before
              adding it to the pattern.
            </p>
            <p>
              Copilot answers inside Bing can arrive with a bing.com referrer,
              which GA4 treats as search. Do not count all Bing traffic as AI.
              Only count it if the Page referrer shows a Copilot path, and
              write that rule down.
            </p>
          </Prose>

          <Subhead id="weekly-handoff">7. Put it in the weekly scorecard</Subhead>
          <Prose>
            <p>
              Copy the weekly AI referral sessions and key events into the AI
              referrals section of the{" "}
              <a href="#scorecard" className={textLink}>scorecard</a>. Put any
              modeled estimate in the separate &ldquo;Modeled estimates&rdquo;
              section.
            </p>
          </Prose>

          <Subhead id="definition-note">8. Keep a short definition note</Subhead>
          <Prose>
            <p>
              Write down, with a date: the sources you count, whether you
              include the native <Code>ai-assistant</Code> medium, the date
              range, and any source you added or removed. When the number is
              questioned, the definition is the answer.
            </p>
          </Prose>
        </Section>

        <Section id="patterns" index="03" title="AI referral source patterns">
          <Prose>
            <p>
              This list decides which visit sources count as AI referrals in
              the kit. It follows the rule in{" "}
              <Ext href={decemberFirst.href}>{decemberFirst.title}</Ext>{" "}
              ({decemberFirst.date}): count AI referrals when, and only when,
              they are identifiable as coming from an answer engine.
            </p>
            <p>
              GA4 matches regular expressions against the whole value by
              default (full match), and channel definitions are not case
              sensitive. Source: Google Analytics Help,{" "}
              <Ext href="https://support.google.com/analytics/answer/1034324">
                About regular expressions (regex)
              </Ext>{" "}
              and{" "}
              <Ext href="https://support.google.com/analytics/answer/13051316">
                Custom channel groups
              </Ext>
              , checked December 16, 2026.
            </p>
            <p>
              The list below is the source list. Its patterns are not anchored,
              so do not paste them into the channel. Paste the{" "}
              <a href="#combined-regex" className={textLink}>
                combined pattern
              </a>{" "}
              or the{" "}
              <a href="#per-assistant" className={textLink}>
                per-assistant patterns
              </a>
              . Those are the ones with start and end anchors (
              <Code>^</Code> and <Code>$</Code>), so the source has to match as
              a whole.
            </p>
          </Prose>

          <ul
            aria-label="AI referral source patterns"
            className="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line"
          >
            {sourcePatterns.map((row) => (
              <li key={row.assistant} className="bg-paper-raised px-4 py-4 sm:px-5">
                <p className="font-medium text-ink">{row.assistant}</p>
                <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                  {row.sources}
                </p>
                <PatternCell
                  pattern={row.pattern}
                  label={`Copy ${row.assistant} reference pattern`}
                />
              </li>
            ))}
            <li className="bg-paper-raised px-4 py-4 sm:px-5">
              <p className="font-medium text-ink">
                Microsoft Copilot in Bing (optional)
              </p>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                bing.com with a Copilot path, visible only in Page referrer
              </p>
              <p className="mt-3">
                <a href="#page-referrer" className={textLink}>
                  See the Page referrer check
                </a>
              </p>
            </li>
          </ul>

          <Prose>
            <p>
              Google&rsquo;s help page for the default channel group describes
              AI Assistant as visits from sources like ChatGPT, Gemini,
              DeepSeek, Copilot, or Grok, and says the channel excludes
              Google&rsquo;s AI Overviews and AI Mode. This named-source list
              is ChatGPT, Perplexity, Gemini, Microsoft Copilot, and Claude.
              DeepSeek and Grok are not in the pattern. Add a source only after
              it shows up in your own reports, and write down the date you
              first saw it.
            </p>
          </Prose>

          <Subhead id="combined-regex">Combined pattern</Subhead>
          <Prose>
            <p>
              Use this on the custom channel &ldquo;AI referrals (named
              sources)&rdquo;. Apply it to the dimension{" "}
              <strong>Source</strong>, condition <strong>matches regex</strong>.
            </p>
            <RegexBlock
              pattern={combinedPattern}
              label="Paste into Source, matches regex"
              copyLabel="Copy combined regex"
            />
          </Prose>

          <Subhead id="per-assistant">One channel per assistant (optional)</Subhead>
          <Prose>
            <p>
              Each pattern below is anchored. Paste it into{" "}
              <strong>Source</strong>, <strong>matches regex</strong>, for that
              assistant&rsquo;s channel.
            </p>
          </Prose>
          <ul
            aria-label="One regex per assistant channel"
            className="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line"
          >
            {perAssistantPatterns.map((row) => (
              <li key={row.channel} className="bg-paper-raised px-4 py-4 sm:px-5">
                <p className="font-medium text-ink">{row.channel}</p>
                <PatternCell
                  pattern={row.pattern}
                  label={`Copy ${row.channel} regex`}
                />
              </li>
            ))}
          </ul>

          <Subhead id="native-medium">The native GA4 medium</Subhead>
          <Prose>
            <p>
              GA4&rsquo;s default channel group has an &ldquo;AI
              Assistant&rdquo; channel: &ldquo;The medium exactly matches
              &lsquo;ai-assistant&rsquo;.&rdquo; Google describes the channel as
              visits from sources like ChatGPT, Gemini, Deepseek, Copilot, or
              Grok, and says it excludes Google&rsquo;s AI Overviews and AI
              Mode. Source: Google Analytics Help,{" "}
              <Ext href="https://support.google.com/analytics/answer/9756891">
                Default channel group
              </Ext>
              , checked December 16, 2026. A condition on <strong>Medium</strong>{" "}
              that &ldquo;exactly matches&rdquo; <Code>ai-assistant</Code> picks
              up this native classification. That is the optional OR condition
              in <a href="#optional-or" className={textLink}>step 6</a> of
              the setup guide.
            </p>
          </Prose>

          <Subhead id="comparison">
            Comparison with Google&rsquo;s example regex
          </Subhead>
          <Prose>
            <p>
              Google&rsquo;s{" "}
              <Ext href="https://support.google.com/analytics/answer/13051316">
                Custom channel groups
              </Ext>{" "}
              help page gives this example regex for an AI assistants channel.
              It is shown here for comparison. Use the kit pattern above in
              your channel.
            </p>
            <RegexBlock
              pattern={googleExamplePattern}
              label="Google example, not the kit pattern"
              copyLabel="Copy Google example regex"
            />
            <p>
              The | sign separates alternatives, and the ^ and $ anchors apply
              only to the first and last alternatives. So the middle
              alternatives can match any source that merely contains those
              letters, for example a domain containing &ldquo;ai&rdquo; or
              &ldquo;gpt&rdquo;. That can pull ordinary referrals into the AI
              channel. The kit pattern matches whole source names instead, so
              the number stays defensible, which is the point of the December 1
              column.
            </p>
          </Prose>

          <Subhead id="test-list">Test list (check before saving)</Subhead>
          <Prose>
            <p>Should match:</p>
            <ul className="flex flex-wrap gap-2">
              {shouldMatch.map((source) => (
                <li
                  key={source}
                  className="rounded-full border border-line bg-paper-raised px-3 py-1 font-mono text-xs text-ink"
                >
                  {source}
                </li>
              ))}
            </ul>
            <p>Should not match:</p>
            <ul className="flex flex-wrap gap-2">
              {shouldNotMatch.map((source) => (
                <li
                  key={source}
                  className="rounded-full border border-line px-3 py-1 font-mono text-xs text-ink"
                >
                  {source}
                </li>
              ))}
            </ul>
            <p>
              A news domain that merely contains &ldquo;ai&rdquo; or
              &ldquo;gpt&rdquo; should not match either.
            </p>
            <p>
              Check this list in a GA4 exploration on a property you control
              before you save the channel. Note which sources actually appear.
              Add a source only after you have seen it.
            </p>
          </Prose>
        </Section>

        <Section
          id="scorecard"
          index="04"
          title="Weekly SEO and AI search scorecard"
        >
          <Prose>
            <p>
              A generic, public weekly SEO and AI search scorecard template. It
              covers search performance, measured AI referrals, AI access and
              readability, content, technical SEO, authority, and modeled
              estimates (kept separate from measured numbers). It contains no
              client data and no employer data.
            </p>
            <p>
              There is also a place to record the decisions you make from the
              numbers. The same two files are linked at the{" "}
              <a href="#downloads" className={textLink}>top of this page</a>.
            </p>
          </Prose>

          <Subhead id="scorecard-files">Files</Subhead>
          <Prose>
            <ul className="list-disc space-y-2 pl-5 marker:text-accent">
              <li>
                <Code>weekly-seo-scorecard-template.csv</Code>: one row per
                metric, in long format. Opens in Google Sheets (File, Import,
                Upload) and Excel.
              </li>
              <li>
                <Code>weekly-seo-scorecard-wide-template.csv</Code>: one row
                per week, one column per metric, for trend charts. The file
                ships with the header row. Add one row per week.
              </li>
            </ul>
          </Prose>
          <div className="mt-6">
            <ScorecardDownloads instance="guide" />
          </div>

          <Subhead id="scorecard-columns">Columns (long format)</Subhead>
          <DataTable
            caption="Long format scorecard columns"
            headers={["Column", "Meaning"]}
            rows={[
              [
                "week_start, week_end",
                "Dates of the reporting week, YYYY-MM-DD",
              ],
              [
                "section",
                "Search performance, AI referrals (measured), AI access and readability, Content, Technical SEO, Authority, Modeled estimates, Actions",
              ],
              ["metric", "What is counted"],
              ["value", "The number or text for that week"],
              ["unit", "clicks, impressions, sessions, pages, and so on"],
              ["source_system", "Where the number came from"],
              ["measurement_type", "measured, modeled, or n/a"],
              [
                "definition_or_notes",
                "How the metric is defined, including which AI sources count",
              ],
              ["owner", "Person responsible for the metric"],
            ]}
          />

          <Subhead id="scorecard-rules">Rules for using it</Subhead>
          <Prose>
            <ol className="list-decimal space-y-2 pl-5 marker:text-ink">
              <li>
                Fill one copy per week. Keep every week, so trends are visible.
              </li>
              <li>
                Use the same dates and definitions each week. If a definition
                changes, note the date and the change.
              </li>
              <li>
                Keep measured AI referrals and modeled estimates in separate
                sections. Never add them together.
              </li>
              <li>
                Treat robots.txt permission and crawler hits as access, not as
                visibility or citation (
                <Ext href={decemberFourteenth.href}>
                  {decemberFourteenth.title}
                </Ext>
                ).
              </li>
              <li>
                Record decisions made from the scorecard in the Actions
                section. That shows the scorecard is used.
              </li>
            </ol>
          </Prose>
        </Section>

        <Section id="feedback" index="05" title="Feedback and adoption">
          <Prose>
            <p>
              If you are an SEO practitioner who uses this kit, or adapts it,
              email{" "}
              <a
                href="mailto:snket@snketdesai.com?subject=AI%20Search%20Measurement%20Kit"
                className={textLink}
              >
                snket@snketdesai.com
              </a>{" "}
              with how you use it or what you changed.
            </p>
          </Prose>
        </Section>

        <Section id="license" index="06" title="Author and license">
          <Prose>
            <p>Snket Desai, Director of SEO, Spot Easy.</p>
            <p>
              This kit is licensed under{" "}
              <a
                href="https://creativecommons.org/licenses/by/4.0/"
                className={textLink}
              >
                CC BY 4.0 (Creative Commons Attribution 4.0 International)
              </a>
              . You may share it and adapt it, including in client work, as
              long as you credit Snket Desai.
            </p>
          </Prose>
        </Section>
      </main>

      <footer className="mt-20 border-t border-line py-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <Link href="/" className={textLink}>
            Back to the homepage
          </Link>
          <p className="text-sm text-ink-faint">
            &copy; {year} {site.name}
          </p>
        </div>
      </footer>
    </div>
  );
}

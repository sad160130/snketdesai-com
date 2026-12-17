import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ScrollReveal } from "@/components/ScrollReveal";
import { AiAuditTool } from "@/components/kit/AiAuditTool";
import { site } from "@/config/site";
import {
  kitCanonical,
  kitDescription,
  kitTitle,
  mediaPostColumn,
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
    type: "website",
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
        alt: "AI Crawler & Citability Checker by Snket Desai",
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
  { href: "#column", label: "Column" },
  { href: "#feedback", label: "Feedback" },
];

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="mt-16 scroll-mt-32 border-t border-line pt-10 sm:mt-20"
    >
      <h2
        id={`${id}-title`}
        className="font-display text-3xl font-light tracking-tight text-ink sm:text-4xl"
      >
        {title}
      </h2>
      <div className="mt-4 space-y-4 text-pretty text-base leading-relaxed text-ink-soft [&_strong]:font-semibold [&_strong]:text-ink">
        {children}
      </div>
    </section>
  );
}

function KitJsonLd() {
  const data = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: kitTitle,
    description: kitDescription,
    url: kitCanonical,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    browserRequirements: "Requires JavaScript",
    isAccessibleForFree: true,
    license: "https://creativecommons.org/licenses/by/4.0/",
    author: {
      "@type": "Person",
      name: "Snket Desai",
      jobTitle: "Director of SEO",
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
          <p className="eyebrow mb-5">Free tool</p>
          <h1 className="text-balance font-display text-5xl font-light leading-[0.98] tracking-tightest text-ink sm:text-6xl">
            {kitTitle}
          </h1>
          <p className="mt-6 max-w-2xl text-pretty text-lg leading-relaxed text-ink-soft sm:text-xl">
            Check whether AI search bots can fetch a URL, and whether the HTML
            is worth citing.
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
            columnTitle={mediaPostColumn.title}
            columnHref={mediaPostColumn.href}
            toolUrl={kitCanonical}
          />
        </div>

        <Section id="column" title="Why a fetch is not a citation">
          <p>
            The checker compares crawler access with the HTML a server actually
            sends. The argument behind those signals is{" "}
            <a
              href={mediaPostColumn.href}
              target="_blank"
              rel="noopener noreferrer"
              className={textLink}
            >
              {mediaPostColumn.title}
            </a>
            {`, ${mediaPostColumn.publication}, ${mediaPostColumn.date}.`}
          </p>
        </Section>

        <Section id="feedback" title="Feedback">
          <p>
            Ran this on a client site or your own domain? Email{" "}
            <a
              href="mailto:snket@snketdesai.com?subject=AI%20Crawler%20and%20Citability%20Checker"
              className={textLink}
            >
              snket@snketdesai.com
            </a>{" "}
            with what it caught or what check you want added next.
          </p>
        </Section>

        <Section id="license" title="Author and license">
          <p>Snket Desai, Director of SEO, Spot Easy.</p>
          <p>
            This checker is licensed under{" "}
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              className={textLink}
            >
              CC BY 4.0 (Creative Commons Attribution 4.0 International)
            </a>
            . You may share it and adapt it, including in client work, as long
            as you credit Snket Desai.
          </p>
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

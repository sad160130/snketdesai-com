import type { ReactNode } from "react";
import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ScrollReveal } from "@/components/ScrollReveal";
import { site } from "@/config/site";
import { mediaPostColumn } from "@/config/ai-search-kit";

const textLink =
  "font-medium text-ink underline decoration-line-strong decoration-1 underline-offset-4 transition-colors duration-300 hover:text-accent hover:decoration-accent";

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
    <section id={id} aria-labelledby={`${id}-title`} className="mt-16 scroll-mt-32 border-t border-line pt-10 sm:mt-20">
      <h2 id={`${id}-title`} className="font-display text-3xl font-light tracking-tight text-ink sm:text-4xl">
        {title}
      </h2>
      <div className="mt-4 space-y-4 text-pretty text-base leading-relaxed text-ink-soft [&_strong]:font-semibold [&_strong]:text-ink">
        {children}
      </div>
    </section>
  );
}

export function ToolPage({
  title,
  canonical,
  description,
  eyebrow,
  subtitle,
  related,
  mailtoSubject,
  children,
}: {
  title: string;
  canonical: string;
  description: string;
  eyebrow: string;
  subtitle: string;
  related: { href: string; label: string }[];
  mailtoSubject: string;
  children: ReactNode;
}) {
  const year = new Date().getFullYear();
  const data = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: title,
    description,
    url: canonical,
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
  const nav = [
    { href: "#audit", label: "Tools" },
    ...related,
    { href: "#column", label: "Column" },
    { href: "#feedback", label: "Feedback" },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl px-5 sm:px-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />
      <ScrollReveal />
      <main id="main">
        <header className="flex items-center justify-between pt-7 sm:pt-9">
          <Link href="/" aria-label="Snket Desai, home" className="font-display text-lg tracking-tightest text-ink">
            S<span className="text-accent">.</span>D
          </Link>
          <ThemeToggle />
        </header>

        <div className="pt-8 sm:pt-12" data-reveal>
          <p className="eyebrow mb-5">{eyebrow}</p>
          <h1 className="text-balance font-display text-5xl font-light leading-[0.98] tracking-tightest text-ink sm:text-6xl">
            {title}
          </h1>
          <p className="mt-6 max-w-2xl text-pretty text-lg leading-relaxed text-ink-soft sm:text-xl">{subtitle}</p>
          <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
            {related.map((link) => (
              <Link key={link.href} href={link.href} className={textLink}>
                {link.label}
              </Link>
            ))}
          </p>
          <p className="mt-6 text-base text-ink">Snket Desai, Director of SEO, Spot Easy</p>
          <p className="mt-2 text-sm text-ink-soft">
            <a href="https://creativecommons.org/licenses/by/4.0/" className={textLink}>
              CC BY 4.0
            </a>
          </p>
        </div>

        <nav
          aria-label="On this page"
          className="sticky top-0 z-20 -mx-5 mt-10 flex flex-wrap gap-x-5 gap-y-2 border-b border-line bg-paper px-5 py-3 text-sm sm:-mx-6 sm:px-6"
        >
          {nav.map((item) =>
            item.href.startsWith("#") ? (
              <a key={item.href} href={item.href} className={textLink}>
                {item.label}
              </a>
            ) : (
              <Link key={item.href} href={item.href} className={textLink}>
                {item.label}
              </Link>
            ),
          )}
        </nav>

        <div className="mt-10">{children}</div>

        <Section id="column" title="Why a fetch is not a citation">
          <p>
            These tools compare crawler access with the HTML a server actually sends. The argument behind those signals is{" "}
            <a href={mediaPostColumn.href} target="_blank" rel="noopener noreferrer" className={textLink}>
              {mediaPostColumn.title}
            </a>
            {`, ${mediaPostColumn.publication}, ${mediaPostColumn.date}.`}
          </p>
        </Section>

        <Section id="feedback" title="Feedback">
          <p>
            Ran a check on a client site or your own domain? Email{" "}
            <a href={`mailto:snket@snketdesai.com?subject=${encodeURIComponent(mailtoSubject)}`} className={textLink}>
              snket@snketdesai.com
            </a>{" "}
            with what it caught or what check you want added next.
          </p>
        </Section>

        <Section id="license" title="Author and license">
          <p>Snket Desai, Director of SEO, Spot Easy.</p>
          <p>
            These tools are licensed under{" "}
            <a href="https://creativecommons.org/licenses/by/4.0/" className={textLink}>
              CC BY 4.0 (Creative Commons Attribution 4.0 International)
            </a>
            . You may share them and adapt them, including in client work, as long as you credit Snket Desai.
          </p>
        </Section>
      </main>

      <footer className="mt-20 border-t border-line py-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <Link href="/" className={textLink}>
            Back to the homepage
          </Link>
          <p className="text-sm text-ink-faint">&copy; {year} {site.name}</p>
        </div>
      </footer>
    </div>
  );
}

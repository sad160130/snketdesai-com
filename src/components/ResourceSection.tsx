import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { kitPath } from "@/config/ai-search-kit";
import type { ResourceItem } from "@/config/site";

export function ResourceSection({ resources }: { resources: ResourceItem[] }) {
  if (resources.length === 0) return null;

  return (
    <section
      id="resources"
      aria-labelledby="resources-heading"
      className="mt-24 sm:mt-32"
    >
      <div data-reveal className="flex items-baseline gap-4">
        <span className="eyebrow">02</span>
        <h2
          id="resources-heading"
          className="font-display text-3xl font-light tracking-tightest text-ink sm:text-4xl"
        >
          Free tools
        </h2>
      </div>

      <div
        data-reveal
        className="mt-8 rounded-2xl border border-line bg-paper-raised p-6 sm:p-8"
      >
        <p className="text-pretty text-base leading-relaxed text-ink">
          {resources.length} free AI search tools, including a Looker Studio AI Search and Organic Opportunity Dashboard.
        </p>
        <ul className="mt-4 space-y-2 text-sm leading-relaxed text-ink-soft sm:text-base">
          {resources.map((resource) => (
            <li key={resource.name}>
              <Link
                href={resource.href}
                className="font-medium text-ink underline decoration-line-strong decoration-1 underline-offset-4 transition-colors duration-300 hover:text-accent hover:decoration-accent"
              >
                {resource.name}
              </Link>
              . {resource.description}
            </li>
          ))}
        </ul>
        <Link
          href={kitPath}
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-paper transition-colors duration-300 hover:bg-accent"
        >
          Open the Free AI Search Tools
          <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}

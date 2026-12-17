import Link from "next/link";
import { ArrowRight } from "lucide-react";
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

      <ul className="mt-10 flex flex-col gap-5">
        {resources.map((resource) => (
          <li key={resource.href} data-reveal>
            <Link
              href={resource.href}
              className="group flex flex-col gap-6 rounded-2xl border border-line bg-paper-raised p-6 transition-all duration-300 hover:-translate-y-1 hover:border-accent/40 hover:shadow-[0_18px_40px_-24px_rgba(0,0,0,0.35)] motion-reduce:hover:translate-y-0 sm:flex-row sm:items-end sm:justify-between sm:p-8"
            >
              <span className="max-w-2xl">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line-strong px-2.5 py-1 text-[0.7rem] font-semibold uppercase tracking-wider text-ink-soft">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-accent"
                  />
                  {resource.badge}
                </span>
                <span className="mt-4 block font-display text-2xl font-medium tracking-tight text-ink sm:text-3xl">
                  {resource.name}
                </span>
                <span className="mt-3 block text-pretty text-[0.95rem] leading-relaxed text-ink-soft sm:text-base">
                  {resource.description}
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-2 text-sm font-medium text-ink-soft transition-colors duration-300 group-hover:text-accent">
                {resource.cta}
                <ArrowRight
                  aria-hidden="true"
                  className="h-[18px] w-[18px] transition-transform duration-300 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
                />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

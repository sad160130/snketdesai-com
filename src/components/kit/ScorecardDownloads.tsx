import { Download } from "lucide-react";
import { scorecardFiles } from "@/config/ai-search-kit";

const cardClass =
  "group flex h-full flex-col rounded-2xl border border-line bg-paper-raised p-5 transition-all duration-300 hover:-translate-y-1 hover:border-accent/40 hover:shadow-[0_18px_40px_-24px_rgba(0,0,0,0.35)] motion-reduce:hover:translate-y-0 sm:p-6";

const buttonClass =
  "mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full border border-ink bg-ink px-4 py-2.5 text-sm font-semibold text-paper transition-colors duration-300 group-hover:bg-transparent group-hover:text-ink";

/** Prominent CSV downloads for both scorecard templates. */
export function ScorecardDownloads({ instance }: { instance: string }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {scorecardFiles.map((file) => {
        const detailId = `${instance}-${file.filename}`;
        return (
          <li key={file.href}>
            <a
              href={file.href}
              download={file.filename}
              aria-label={`Download ${file.title} CSV`}
              aria-describedby={detailId}
              className={cardClass}
            >
              <span className="font-display text-xl font-medium tracking-tight text-ink">
                {file.title}
              </span>
              <span
                id={detailId}
                className="mt-2 flex-1 text-pretty text-sm leading-relaxed text-ink-soft"
              >
                {file.detail}
              </span>
              <span className={buttonClass}>
                <Download aria-hidden="true" className="h-4 w-4" />
                Download CSV
              </span>
              <span className="mt-3 font-mono text-[0.7rem] leading-relaxed text-ink-faint">
                /ai-search-measurement-kit/
                <wbr />
                {file.filename}
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

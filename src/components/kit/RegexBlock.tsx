import { CopyButton } from "@/components/kit/CopyButton";

/** A GA4 regex with a copy button. The copied text is the pattern exactly. */
export function RegexBlock({
  pattern,
  label,
  copyLabel,
}: {
  pattern: string;
  label: string;
  copyLabel: string;
}) {
  return (
    <figure className="mt-4 overflow-hidden rounded-xl border border-line bg-paper-raised">
      <figcaption className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-faint">
          {label}
        </span>
        <CopyButton text={pattern} label={copyLabel} />
      </figcaption>
      <pre className="overflow-x-auto p-4 text-sm leading-relaxed text-ink">
        <code className="block whitespace-pre-wrap break-all font-mono">
          {pattern}
        </code>
      </pre>
    </figure>
  );
}

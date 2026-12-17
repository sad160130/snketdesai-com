"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

function copyWithFallback(text: string): boolean {
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.left = "-9999px";
  document.body.appendChild(field);
  field.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(field);
  return ok;
}

/**
 * Copies a GA4 regex (or any exact string) without changing whitespace.
 * `label` is the accessible name, for example "Copy combined regex".
 */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "copied" | "error">("idle");
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  async function onCopy() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = copyWithFallback(text);
    }
    setState(ok ? "copied" : "error");
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 2000);
  }

  const visible =
    state === "copied" ? "Copied" : state === "error" ? "Copy failed" : "Copy";
  const announced =
    state === "copied"
      ? "Copied to clipboard"
      : state === "error"
        ? "Copy failed"
        : "";

  return (
    <>
      <button
        type="button"
        onClick={onCopy}
        aria-label={state === "idle" ? label : `${label}. ${announced}`}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line-strong bg-paper px-3 py-1.5 text-xs font-semibold text-ink-soft transition-colors duration-300 hover:border-accent hover:text-accent"
      >
        {state === "copied" ? (
          <Check aria-hidden="true" className="h-3.5 w-3.5" />
        ) : (
          <Copy aria-hidden="true" className="h-3.5 w-3.5" />
        )}
        {visible}
      </button>
      <span className="sr-only" aria-live="polite">
        {announced}
      </span>
    </>
  );
}

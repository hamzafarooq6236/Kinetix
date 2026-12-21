"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

interface CopyPassportLinkProps {
  publicPath: string;
}

export function CopyPassportLink({ publicPath }: CopyPassportLinkProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  async function handleCopy() {
    setCopyError(null);
    try {
      const fullUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}${publicPath}`
          : publicPath;
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopyError("Copy unavailable in this browser; copy the path shown on the left.");
    }
  }

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)]"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Link copied</span>
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Copy public link</span>
          </>
        )}
      </button>
      <span role="status" className="sr-only">
        {copied ? "Public Passport link copied to clipboard" : ""}
      </span>
      {copyError ? (
        <span role="alert" className="text-[11px] text-[var(--color-fail)]">
          {copyError}
        </span>
      ) : null}
    </div>
  );
}

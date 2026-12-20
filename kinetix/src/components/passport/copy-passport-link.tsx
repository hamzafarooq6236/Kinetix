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
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-3.5 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90"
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
      {copyError ? (
        <span role="alert" className="text-[11px] text-[var(--color-fail)]">
          {copyError}
        </span>
      ) : null}
    </div>
  );
}

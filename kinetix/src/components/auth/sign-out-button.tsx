"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";

interface SignOutButtonProps {
  compact?: boolean;
}

export function SignOutButton({ compact = false }: SignOutButtonProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/signout", { method: "POST" });
      router.push("/signin");
      router.refresh();
    } catch {
      router.push("/signin");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={signingOut}
      aria-label={signingOut ? "Signing out" : "Sign out"}
      className={
        compact
          ? "flex min-h-[48px] w-[58px] flex-col items-center justify-center gap-1 rounded-[10px] px-1 py-2 text-[10.5px] leading-tight font-medium text-[var(--color-rail-muted)] transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          : "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-surface)] px-3.5 py-2 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-canvas)] disabled:cursor-not-allowed disabled:opacity-60"
      }
    >
      <LogOut
        className={compact ? "h-[18px] w-[18px] shrink-0" : "h-4 w-4 shrink-0"}
        aria-hidden="true"
      />
      <span>{signingOut ? "Leaving…" : "Sign out"}</span>
    </button>
  );
}

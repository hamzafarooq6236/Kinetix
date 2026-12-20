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
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={signingOut}
      className={
        compact
          ? "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--color-rail-muted)] transition-colors hover:bg-white/10 hover:text-white disabled:opacity-60"
          : "inline-flex items-center gap-2 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3.5 py-2 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-canvas)] disabled:opacity-60"
      }
    >
      <LogOut className="h-4 w-4" aria-hidden="true" />
      <span>{signingOut ? "Signing out…" : "Sign out"}</span>
    </button>
  );
}

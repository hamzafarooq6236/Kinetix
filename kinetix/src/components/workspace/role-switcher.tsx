"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  AlertCircle,
  ArrowRight,
  ArrowRightLeft,
  Briefcase,
  PlusCircle,
  User,
} from "lucide-react";
import type { RoleProfileStatus } from "@/generated/prisma/client";
import type { MarketplaceRole } from "@/server/rules/onboarding";

export interface RoleSwitcherProps {
  activeRole: MarketplaceRole | null;
  activeRoles: readonly MarketplaceRole[];
  clientProfileStatus: RoleProfileStatus | null;
  freelancerProfileStatus: RoleProfileStatus | null;
  inactiveSecondRole: MarketplaceRole | null;
  compact?: boolean;
}

interface SwitchErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

export function RoleSwitcher({
  activeRole,
  activeRoles,
  clientProfileStatus,
  freelancerProfileStatus,
  inactiveSecondRole,
  compact = false,
}: RoleSwitcherProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [switchingTo, setSwitchingTo] = useState<MarketplaceRole | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const displayedRole = switchingTo ?? activeRole;
  const isBusy = switchingTo !== null || isPending;

  async function handleSwitch(targetRole: MarketplaceRole) {
    if (targetRole === activeRole || isBusy) {
      return;
    }
    setErrorMessage(null);
    setSwitchingTo(targetRole);
    try {
      const response = await fetch("/api/account/role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: targetRole }),
      });
      const payload = (await response.json()) as {
        activeRole?: MarketplaceRole | null;
      } & SwitchErrorPayload;

      if (!response.ok) {
        setErrorMessage(
          payload.error?.message ?? `Unable to switch to ${targetRole}.`,
        );
        setSwitchingTo(null);
        return;
      }

      startTransition(() => {
        router.refresh();
        setSwitchingTo(null);
      });
    } catch {
      setErrorMessage("Network error while switching active role.");
      setSwitchingTo(null);
    }
  }

  const inactiveStatus =
    inactiveSecondRole === "Client"
      ? clientProfileStatus
      : inactiveSecondRole === "Freelancer"
        ? freelancerProfileStatus
        : null;

  const secondRoleActionLabel = inactiveSecondRole
    ? inactiveStatus === "Incomplete"
      ? `Continue ${inactiveSecondRole} setup`
      : `Activate ${inactiveSecondRole} role`
    : null;

  if (compact) {
    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-slate)]">
            <ArrowRightLeft className="h-3.5 w-3.5 text-[var(--color-muted)]" aria-hidden="true" />
            Workspace roles
          </span>
          <span className="text-xs text-[var(--color-muted)] tabular-nums">
            {activeRoles.length}/2 active
          </span>
        </div>

        {activeRoles.length > 0 ? (
          <div
            role="group"
            aria-label="Switch active marketplace role"
            className="grid grid-cols-2 gap-1.5"
          >
            {activeRoles.map((role) => {
              const selected = displayedRole === role;
              const busy = switchingTo === role;
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => handleSwitch(role)}
                  disabled={isBusy}
                  aria-pressed={selected}
                  className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    selected
                      ? "bg-[var(--color-rail)] text-white"
                      : "border border-[var(--color-line-strong)] bg-white text-[var(--color-ink)] hover:bg-[var(--color-canvas)]"
                  } disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  {role === "Client" ? (
                    <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">{busy ? "Switching…" : role}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[var(--color-muted)]">
            Complete setup to activate your first role.
          </p>
        )}

        {inactiveSecondRole && secondRoleActionLabel ? (
          <Link
            href={`/onboarding?role=${inactiveSecondRole}`}
            className="inline-flex min-h-[38px] w-full items-center justify-between gap-1.5 rounded-lg border border-[var(--color-accent)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)]"
          >
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <PlusCircle
                className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]"
                aria-hidden="true"
              />
              <span className="truncate">{secondRoleActionLabel}</span>
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </Link>
        ) : null}

        {errorMessage ? (
          <p
            role="alert"
            aria-live="polite"
            className="flex items-start gap-1.5 text-xs text-[var(--color-fail)]"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2.5">
        {activeRoles.length > 0 ? (
          <div
            role="group"
            aria-label="Switch active marketplace role"
            className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-canvas)] p-1"
          >
            {activeRoles.map((role) => {
              const selected = displayedRole === role;
              const busy = switchingTo === role;
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => handleSwitch(role)}
                  disabled={isBusy}
                  aria-pressed={selected}
                  className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-[36px] ${
                    selected
                      ? "bg-[var(--color-rail)] text-white"
                      : "text-[var(--color-ink)] hover:bg-white"
                  } disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  {role === "Client" ? (
                    <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{busy ? "Switching…" : role}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <span className="inline-flex min-h-[40px] items-center rounded-lg border border-[var(--color-hairline)] bg-[var(--color-canvas)] px-3 py-1.5 text-xs text-[var(--color-muted)]">
            No active role yet
          </span>
        )}

        {inactiveSecondRole && secondRoleActionLabel ? (
          <Link
            href={`/onboarding?role=${inactiveSecondRole}`}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--color-accent)] bg-white px-3.5 py-2 text-xs font-medium text-[var(--color-accent-ink)] transition-colors hover:bg-[var(--color-accent-soft)] sm:min-h-[38px]"
          >
            <PlusCircle className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
            <span>{secondRoleActionLabel}</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      {errorMessage ? (
        <p
          role="alert"
          aria-live="polite"
          className="flex items-start gap-1.5 text-xs text-[var(--color-fail)]"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </p>
      ) : null}
    </div>
  );
}

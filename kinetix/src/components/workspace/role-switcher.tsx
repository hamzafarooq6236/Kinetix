"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowRight, ArrowRightLeft, Briefcase, PlusCircle, User } from "lucide-react";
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
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-[0.08em] text-[var(--color-muted)] uppercase">
            <ArrowRightLeft className="h-3 w-3" aria-hidden="true" />
            Active roles
          </span>
          <span className="text-[11px] text-[var(--color-muted)]">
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
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    selected
                      ? "bg-[var(--color-rail)] text-white"
                      : "border border-[#D7D9E3] bg-white text-[var(--color-ink)] hover:bg-[var(--color-canvas)]"
                  } disabled:opacity-60`}
                >
                  {role === "Client" ? (
                    <Briefcase className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <User className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>{busy ? "Switching…" : role}</span>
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
            className="inline-flex w-full items-center justify-between gap-1.5 rounded-lg border border-dashed border-[#C7C2F4] bg-[var(--color-accent-soft)]/70 px-2.5 py-1.5 text-xs font-medium text-[var(--color-rail)] transition-colors hover:bg-[var(--color-accent-soft)]"
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <PlusCircle
                className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]"
                aria-hidden="true"
              />
              <span className="truncate">{secondRoleActionLabel}</span>
            </span>
            <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
          </Link>
        ) : null}

        {errorMessage ? (
          <p role="alert" className="text-xs text-[var(--color-fail)]">
            {errorMessage}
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
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-hairline)] bg-[var(--color-canvas)] p-1"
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
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    selected
                      ? "bg-[var(--color-rail)] text-white"
                      : "text-[var(--color-ink)] hover:bg-white"
                  } disabled:opacity-60`}
                >
                  {role === "Client" ? (
                    <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <User className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{busy ? `Switching to ${role}…` : role}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <span className="inline-flex items-center rounded-lg border border-[var(--color-hairline)] bg-[var(--color-canvas)] px-3 py-1.5 text-xs text-[var(--color-muted)]">
            No active role yet
          </span>
        )}

        {inactiveSecondRole && secondRoleActionLabel ? (
          <Link
            href={`/onboarding?role=${inactiveSecondRole}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9D4FA] bg-[var(--color-accent-soft)] px-3 py-1.5 text-xs font-medium text-[var(--color-accent)] transition-colors hover:bg-[#E4E0FC]"
          >
            <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{secondRoleActionLabel}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      {errorMessage ? (
        <p role="alert" className="text-xs text-[var(--color-fail)]">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
